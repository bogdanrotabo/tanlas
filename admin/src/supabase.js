/* Copy of the visit statistics in Supabase (owner's call, 2026-12-13).
 *
 * D1 (tanlas-analytics) stays the source of truth and the admin panel keeps
 * reading from it. This Worker copies new and changed visits and events to the
 * Supabase project "tanlas" from the server, so visitors' browsers never talk
 * to Supabase and the site still makes no third-party requests.
 *
 * Calls go to four Postgres functions (admin/supabase-mirror.sql) with the
 * publishable key and SUPABASE_SYNC_SECRET; Supabase keeps only the secret's
 * hash. tanlas_sync_claim lets one caller through per interval and returns the
 * time from which rows changed since the last complete copy. The daily cron
 * forces a copy and removes rows older than RETENTION_DAYS from the copy too,
 * the same rule as in D1. A failed copy never affects a visitor's request.
 *
 * Not copied: salts, login_tokens, admin_sessions.
 */

const VISIT_COLUMNS = "id, day, visitor, started, last_seen, engaged_ms, pages, actions, country, region, device, browser, os, lang, referrer, entry, utm_source, utm_campaign";
const EVENT_COLUMNS = "id, visit_id, ts, type, path, name, detail";
const CHUNK = 500;
const OVERLAP_MS = 5 * 60 * 1000;   // rows written while a copy runs are picked up by the next one
const ISOLATE_PAUSE_MS = 60 * 1000;
let lastAttempt = 0;

export function supabaseReady(env) {
  return Boolean(env && env.DB && /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.SUPABASE_URL || "") &&
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(env.SUPABASE_PUBLISHABLE_KEY || "") &&
    typeof env.SUPABASE_SYNC_SECRET === "string" && env.SUPABASE_SYNC_SECRET.length >= 32);
}

async function rpc(env, send, name, args) {
  const res = await send(env.SUPABASE_URL + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(Object.assign({ p_secret: env.SUPABASE_SYNC_SECRET }, args)),
  });
  if (!res.ok) throw new Error("Supabase " + name + " answered " + res.status);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function pushRows(env, send, table, rows) {
  for (let i = 0; i < rows.length; i += CHUNK)
    await rpc(env, send, "tanlas_sync_push", { p_table: table, p_rows: rows.slice(i, i + CHUNK) });
}

// Returns { skipped: true } when it is not this caller's turn, otherwise the
// number of visits and events copied.
export async function syncToSupabase(env, opts) {
  const o = opts || {};
  const send = o.fetch || fetch;
  if (!supabaseReady(env)) return { skipped: true };
  const started = o.now || Date.now();
  if (!o.force) {
    if (started - lastAttempt < ISOLATE_PAUSE_MS) return { skipped: true };
    lastAttempt = started;
  }
  const cursor = await rpc(env, send, "tanlas_sync_claim", { p_interval_seconds: o.force ? 60 : 600 });
  if (cursor === null || cursor === undefined) return { skipped: true };
  const since = Number(cursor) || 0;
  const visits = (await env.DB.prepare("SELECT " + VISIT_COLUMNS + " FROM visits WHERE last_seen >= ?").bind(since).all()).results || [];
  const events = (await env.DB.prepare("SELECT " + EVENT_COLUMNS + " FROM events WHERE ts >= ?").bind(since).all()).results || [];
  await pushRows(env, send, "visits", visits);
  await pushRows(env, send, "events", events);
  const counts = { visits: visits.length, events: events.length };
  await rpc(env, send, "tanlas_sync_done", { p_cursor_ms: Math.max(0, started - OVERLAP_MS), p_counts: counts });
  return counts;
}

export async function pruneSupabase(env, cutMs, opts) {
  if (!supabaseReady(env)) return 0;
  return rpc(env, (opts && opts.fetch) || fetch, "tanlas_sync_prune", { p_cut_ms: cutMs });
}

// For the fetch handler: copy in the background, never throwing.
export function scheduleSupabaseSync(env, ctx, opts) {
  if (!supabaseReady(env) || !ctx || typeof ctx.waitUntil !== "function") return;
  ctx.waitUntil(syncToSupabase(env, opts).catch((err) => console.error("Supabase copy failed", err && err.message)));
}
