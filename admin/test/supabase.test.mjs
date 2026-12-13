// Run with: node --test admin/test
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../src/worker.js";
import { pruneSupabase, scheduleSupabaseSync, supabaseReady, syncToSupabase } from "../src/supabase.js";

const settings = {
  SUPABASE_URL: "https://mtpshpzlgghmrrvcdcan.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_unit_fixture",
  SUPABASE_SYNC_SECRET: "s".repeat(64),
  RETENTION_DAYS: "395",
};

// A small D1 stand-in over node:sqlite with the real schema.
function d1() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const stmt = (q, params = []) => ({
    bind: (...v) => stmt(q, v),
    first: async () => sql.prepare(q).get(...params) || null,
    run: async () => { sql.prepare(q).run(...params); return { success: true }; },
    all: async () => ({ success: true, results: sql.prepare(q).all(...params) }),
    _run: () => sql.prepare(q).run(...params),
  });
  return { sql, DB: { prepare: stmt, batch: async (list) => list.map((s) => s._run()) } };
}

function seed(sql, now) {
  const visit = sql.prepare("INSERT INTO visits (id, day, visitor, started, last_seen, pages, country) VALUES (?, ?, ?, ?, ?, 1, 'CH')");
  visit.run("old-visit", "2026-01-01", "v-old", now - 30 * 86400000, now - 30 * 86400000);
  visit.run("new-visit", "2026-12-13", "v-new", now - 1000, now - 500);
  const event = sql.prepare("INSERT INTO events (visit_id, ts, type, path) VALUES (?, ?, 'pageview', '/')");
  event.run("old-visit", now - 30 * 86400000);
  event.run("new-visit", now - 900);
  sql.prepare("INSERT INTO login_tokens (hash, email, expires, created) VALUES ('tok-hash', 'owner@example.com', ?, ?)").run(now + 9e5, now);
  sql.prepare("INSERT INTO admin_sessions (hash, email, created, expires) VALUES ('sess-hash', 'owner@example.com', ?, ?)").run(now, now + 9e5);
  sql.prepare("INSERT INTO salts (day, salt) VALUES ('2026-12-13', 'secret-salt')").run();
}

function fakeSupabase({ cursor = 0, status = 200 } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const name = url.split("/rpc/")[1], body = JSON.parse(init.body);
    calls.push({ url, name, headers: init.headers, body });
    if (status !== 200) return new Response("{}", { status });
    if (name === "tanlas_sync_done") return new Response(null, { status: 204 });
    const result = name === "tanlas_sync_claim" ? cursor : name === "tanlas_sync_push" ? body.p_rows.length : 0;
    return new Response(JSON.stringify(result), { status: 200 });
  };
  return { calls, fetch };
}

test("readiness needs the URL, the publishable key, a long secret and D1", () => {
  const { DB } = d1();
  assert.ok(supabaseReady({ DB, ...settings }));
  for (const change of [{ SUPABASE_URL: "https://evil.example" }, { SUPABASE_PUBLISHABLE_KEY: "eyJhbGci" }, { SUPABASE_SYNC_SECRET: "short" }, { DB: undefined }])
    assert.equal(supabaseReady({ DB, ...settings, ...change }), false);
});

test("the first copy sends every visit and event and nothing from the sign-in tables", async () => {
  const { DB, sql } = d1(), now = Date.now();
  seed(sql, now);
  const { calls, fetch } = fakeSupabase({ cursor: 0 });
  const counts = await syncToSupabase({ DB, ...settings }, { force: true, fetch, now });
  assert.deepEqual(counts, { visits: 2, events: 2 });
  assert.deepEqual(calls.map((c) => c.name), ["tanlas_sync_claim", "tanlas_sync_push", "tanlas_sync_push", "tanlas_sync_done"]);
  for (const c of calls) {
    assert.equal(c.headers.apikey, settings.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(c.body.p_secret, settings.SUPABASE_SYNC_SECRET);
  }
  const sent = JSON.stringify(calls);
  for (const secret of ["tok-hash", "sess-hash", "secret-salt", "owner@example.com"]) assert.ok(!sent.includes(secret), secret);
  assert.equal(calls[3].body.p_cursor_ms, now - 5 * 60 * 1000);
});

test("later copies send only rows changed since the cursor", async () => {
  const { DB, sql } = d1(), now = Date.now();
  seed(sql, now);
  const { calls, fetch } = fakeSupabase({ cursor: now - 60000 });
  const counts = await syncToSupabase({ DB, ...settings }, { force: true, fetch, now });
  assert.deepEqual(counts, { visits: 1, events: 1 });
  assert.deepEqual(calls.filter((c) => c.name === "tanlas_sync_push").map((c) => c.body.p_rows.map((r) => r.visit_id || r.id)), [["new-visit"], ["new-visit"]]);
});

test("a caller that loses the claim copies nothing, and big tables go in chunks", async () => {
  const { DB, sql } = d1(), now = Date.now();
  const busy = fakeSupabase({ cursor: null });
  assert.deepEqual(await syncToSupabase({ DB, ...settings }, { force: true, fetch: busy.fetch, now }), { skipped: true });
  assert.equal(busy.calls.length, 1);
  const ins = sql.prepare("INSERT INTO events (visit_id, ts, type) VALUES ('v', ?, 'action')");
  for (let i = 0; i < 1001; i++) ins.run(now - i);
  const { calls, fetch } = fakeSupabase({ cursor: 0 });
  await syncToSupabase({ DB, ...settings }, { force: true, fetch, now });
  assert.deepEqual(calls.filter((c) => c.body.p_table === "events").map((c) => c.body.p_rows.length), [500, 500, 1]);
});

test("the daily cron keeps D1's retention, then copies and prunes the copy with the same cut", async () => {
  const { DB, sql } = d1(), now = Date.now();
  seed(sql, now);
  const { calls, fetch } = fakeSupabase({ cursor: 0 });
  const real = globalThis.fetch;
  globalThis.fetch = fetch;
  try { await worker.scheduled({}, { DB, ...settings, RETENTION_DAYS: "7" }, {}); } finally { globalThis.fetch = real; }
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM visits").get().n, 1);
  assert.deepEqual(calls.map((c) => c.name), ["tanlas_sync_claim", "tanlas_sync_push", "tanlas_sync_push", "tanlas_sync_done", "tanlas_sync_prune"]);
  const cut = calls.at(-1).body.p_cut_ms;
  assert.ok(Math.abs(cut - (now - 7 * 86400000)) < 5000);
});

test("without the Supabase settings the cron and the tracker behave as before", async () => {
  const { DB, sql } = d1(), now = Date.now();
  seed(sql, now);
  const { calls, fetch } = fakeSupabase();
  const real = globalThis.fetch;
  globalThis.fetch = fetch;
  try { await worker.scheduled({}, { DB, RETENTION_DAYS: "7" }, {}); } finally { globalThis.fetch = real; }
  assert.equal(calls.length, 0);
  assert.equal(await pruneSupabase({ DB }, 0, { fetch }), 0);
});

test("a tracked page view schedules a background copy that never fails the request", async () => {
  const { DB } = d1();
  const waits = [], errors = [], log = console.error;
  const { fetch } = fakeSupabase({ status: 401 });
  const real = globalThis.fetch;
  globalThis.fetch = fetch;
  console.error = (...a) => errors.push(a.join(" "));
  try {
    const req = new Request("https://tanlas.ch/api/t", { method: "POST", body: JSON.stringify({ t: "pv", p: "/", l: "de" }),
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh)", "Sec-Fetch-Site": "same-origin", "CF-Connecting-IP": "203.0.113.9" } });
    const res = await worker.fetch(req, { DB, ...settings }, { waitUntil: (p) => waits.push(p) });
    assert.equal(res.status, 204);
    assert.equal(waits.length, 1);
    await Promise.all(waits);
  } finally { globalThis.fetch = real; console.error = log; }
  assert.equal(errors.length, 1);
  assert.ok(errors[0].startsWith("Supabase copy failed"));
  assert.ok(!errors[0].includes(settings.SUPABASE_SYNC_SECRET));
});

test("scheduleSupabaseSync does nothing without waitUntil", () => {
  const { DB } = d1();
  assert.doesNotThrow(() => scheduleSupabaseSync({ DB, ...settings }, {}));
});
