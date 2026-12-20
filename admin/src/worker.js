/* Tanlas admin: visit statistics and the admin panel.
 *
 * Routes (on tanlas.ch, in front of GitHub Pages):
 *   POST /api/t                 statistics from /t.js
 *   GET  /api/visits            two public numbers for the page: visitors and online now
 *   GET  /admin                 login page, or the panel when signed in
 *   POST /api/admin/login       sends a sign-in link, only to ALLOWED_EMAILS
 *   GET  /admin/verify?t=…      page with a button that confirms the link
 *   POST /admin/verify          uses the link, sets the session cookie
 *   POST /api/admin/logout
 *   GET  /api/admin/stats?days=N
 *   GET  /api/admin/visit?id=…
 *   GET  /admin/app.js, /admin/app.css
 *
 * Visits and events are also copied to Supabase (see supabase.js).
 *
 * The allow list is checked on the server: when the link is requested, when
 * it is used, and on every admin call (removing an address from the secret
 * ends that person's sessions at once).
 */
import { LOGIN_HTML, VERIFY_HTML, PANEL_HTML, APP_JS, APP_CSS } from "./ui.js";
import { pruneSupabase, scheduleSupabaseSync, syncToSupabase } from "./supabase.js";

const COOKIE = "__Host-tadm";
const SESSION_DAYS = 30;
const TOKEN_MINUTES = 15;
const VISIT_GAP_MS = 30 * 60 * 1000;
const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|java\/|go-http|monitor|uptime|scan/i;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    try {
      if (p === "/api/t" && request.method === "POST") {
        const res = await track(request, env);
        scheduleSupabaseSync(env, ctx);
        return res;
      }
      if (p === "/api/visits" && request.method === "GET") return await publicVisits(env);
      if (p === "/admin" || p === "/admin/") return await adminPage(request, env);
      if (p === "/admin/app.js") return asset(APP_JS, "text/javascript; charset=utf-8");
      if (p === "/admin/app.css") return asset(APP_CSS, "text/css; charset=utf-8");
      if (p === "/admin/verify" && request.method === "GET") return verifyPage(url);
      if (p === "/admin/verify" && request.method === "POST") return await verifyUse(request, env);
      if (p === "/api/admin/login" && request.method === "POST") return await login(request, env, url);
      if (p === "/api/admin/logout" && request.method === "POST") return await logout(request, env);
      if (p === "/api/admin/stats") return await withAdmin(request, env, (who) => stats(env, url, who));
      if (p === "/api/admin/visit") return await withAdmin(request, env, () => visit(env, url));
      if (p.startsWith("/admin") || p.startsWith("/api/")) return new Response("Not found", { status: 404, headers: secHeaders() });
      if (url.hostname.endsWith(".workers.dev")) return Response.redirect(url.origin + "/admin", 302); // preview: no site behind it
      return fetch(request); // anything else goes on to the site
    } catch (err) {
      console.error(err && err.stack || err);
      return json({ error: "server" }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    const days = parseInt(env.RETENTION_DAYS || "395", 10);
    const cut = Date.now() - days * 86400000;
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM events WHERE ts < ?").bind(cut),
      env.DB.prepare("DELETE FROM visits WHERE started < ?").bind(cut),
      env.DB.prepare("DELETE FROM login_tokens WHERE expires < ?").bind(now - 86400000),
      env.DB.prepare("DELETE FROM admin_sessions WHERE expires < ?").bind(now),
      env.DB.prepare("DELETE FROM salts WHERE day < ?").bind(dayOf(now - 2 * 86400000)),
    ]);
    // The Supabase copy: bring it up to date, then apply the same retention.
    try {
      await syncToSupabase(env, { force: true });
      await pruneSupabase(env, cut);
    } catch (err) {
      console.error("Supabase copy failed", err && err.message);
    }
  },
};

/* ------------------------------------------------------------ helpers -- */

function secHeaders(extra) {
  return Object.assign({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin", // "no-referrer" makes browsers send Origin: null on our own form posts
    "X-Frame-Options": "DENY",
    "X-Robots-Tag": "noindex, nofollow",
  }, extra || {});
}
function json(obj, status, extra) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: secHeaders(Object.assign({ "Content-Type": "application/json; charset=utf-8" }, extra || {})) });
}
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
function html(body, status, extra) {
  return new Response(body, { status: status || 200, headers: secHeaders(Object.assign({ "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP }, extra || {})) });
}
function asset(body, type) {
  return new Response(body, { headers: secHeaders({ "Content-Type": type, "Cache-Control": "no-cache" }) });
}
function dayOf(ms) { return new Date(ms).toISOString().slice(0, 10); }
function hex(buf) { return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
async function sha256(s) { return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); }
function randomToken(n) {
  const b = crypto.getRandomValues(new Uint8Array(n || 32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function allowed(env) {
  return String(env.ALLOWED_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}
function normEmail(s) { return String(s || "").trim().toLowerCase().slice(0, 200); }
function getCookie(request, name) {
  const c = request.headers.get("Cookie") || "";
  for (const part of c.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return "";
}
function sameOrigin(request) {
  // Browsers say where a request comes from in Sec-Fetch-Site; it is reliable even
  // when Origin is "null" (a page served with a strict referrer policy).
  const site = request.headers.get("Sec-Fetch-Site");
  if (site) return site === "same-origin" || site === "none";
  const o = request.headers.get("Origin");
  if (!o || o === "null") return true; // older browsers / sendBeacon; cookies are SameSite=Strict anyway
  try { return new URL(o).host === new URL(request.url).host; } catch (e) { return false; }
}
function clip(s, n) { return s == null ? null : String(s).slice(0, n); }
function cleanPath(p) {
  p = String(p || "/").split("?")[0].split("#")[0].slice(0, 120);
  return p.startsWith("/") ? p : "/";
}

async function currentAdmin(request, env) {
  const v = getCookie(request, COOKIE);
  if (!v || v.length > 100) return null;
  const row = await env.DB.prepare("SELECT email, expires FROM admin_sessions WHERE hash = ?").bind(await sha256(v)).first();
  if (!row || row.expires < Date.now()) return null;
  if (!allowed(env).includes(row.email)) return null; // removed from the list: out at once
  return row.email;
}
async function withAdmin(request, env, fn) {
  const who = await currentAdmin(request, env);
  if (!who) return json({ error: "auth" }, 401);
  return fn(who);
}

/* ---------------------------------------------------------- tracking -- */

async function daySalt(env, day) {
  const row = await env.DB.prepare("SELECT salt FROM salts WHERE day = ?").bind(day).first();
  if (row) return row.salt;
  const salt = randomToken(32);
  await env.DB.prepare("INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)").bind(day, salt).run();
  const again = await env.DB.prepare("SELECT salt FROM salts WHERE day = ?").bind(day).first();
  return again.salt;
}

function parseUA(ua) {
  let device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? "tabletă" : /Mobi|iPhone|Android/i.test(ua) ? "mobil" : "desktop";
  let os = /Windows/i.test(ua) ? "Windows" : /iPhone|iPad|iOS/i.test(ua) ? "iOS" : /Mac OS X|Macintosh/i.test(ua) ? "macOS"
    : /Android/i.test(ua) ? "Android" : /Linux/i.test(ua) ? "Linux" : "altul";
  let browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung"
    : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "altul";
  return { device, os, browser };
}

/* The two numbers the site shows beside "Swiss made". Aggregates only: no
   visitor id, country, page or time leaves the database. "Visitors" counts one
   per person per day (the visitor hash changes daily), over the retention
   window; "online" counts the visitors whose page reported in the last 60
   seconds (t.js reports every 30 seconds while the page is visible). The
   browsers that are not counted (Do Not Track, GPC, admins, bots) are not in
   either number. */
async function publicVisits(env) {
  const row = await env.DB.prepare(
    "SELECT COUNT(DISTINCT day || '|' || visitor) AS total, " +
    "COUNT(DISTINCT CASE WHEN last_seen > ? THEN visitor END) AS online FROM visits"
  ).bind(Date.now() - 60000).first();
  return json({ total: Number(row && row.total) || 0, online: Number(row && row.online) || 0 });
}

async function track(request, env) {
  const ok = new Response(null, { status: 204, headers: secHeaders() });
  if (!sameOrigin(request)) return ok;
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || BOT_RE.test(ua)) return ok;
  if (request.headers.get("DNT") === "1" || request.headers.get("Sec-GPC") === "1") return ok;
  const len = parseInt(request.headers.get("Content-Length") || "0", 10);
  if (len > 4000) return ok;
  let b;
  try { b = JSON.parse(await request.text()); } catch (e) { return ok; }
  if (!b || typeof b !== "object" || !["pv", "ev", "end"].includes(b.t)) return ok;
  if (await currentAdmin(request, env)) return ok; // our own visits are not counted

  const now = Date.now();
  const day = dayOf(now);
  const ip = request.headers.get("CF-Connecting-IP") || "";
  const salt = await daySalt(env, day);
  const visitor = (await sha256(salt + "|" + ip + "|" + ua + "|" + new URL(request.url).host)).slice(0, 24);
  const path = cleanPath(b.p);
  const cf = request.cf || {};

  let v = await env.DB.prepare(
    "SELECT id, actions, pages FROM visits WHERE visitor = ? AND last_seen > ? ORDER BY last_seen DESC LIMIT 1"
  ).bind(visitor, now - VISIT_GAP_MS).first();

  if (!v) {
    if (b.t !== "pv") return ok; // a visit starts with a page view
    const u = parseUA(ua);
    const id = visitor + "-" + now.toString(36);
    await env.DB.prepare(
      `INSERT INTO visits (id, day, visitor, started, last_seen, engaged_ms, pages, actions, country, region, device, browser, os, lang, referrer, entry, utm_source, utm_campaign)
       VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, day, visitor, now, now, clip(cf.country, 2), clip(cf.region, 60), u.device, u.browser, u.os,
      clip(b.l, 8), clip(b.r, 100), path, clip(b.us, 60), clip(b.uc, 60)).run();
    v = { id, actions: 0, pages: 0 };
  }
  if (v.actions + v.pages > 600) return ok; // runaway page or abuse

  const stmts = [];
  if (b.t === "pv") {
    stmts.push(env.DB.prepare("INSERT INTO events (visit_id, ts, type, path, name, detail) VALUES (?, ?, 'pageview', ?, NULL, ?)")
      .bind(v.id, now, path, clip(b.r, 100)));
    stmts.push(env.DB.prepare("UPDATE visits SET pages = pages + 1, last_seen = ?, lang = COALESCE(lang, ?) WHERE id = ?").bind(now, clip(b.l, 8), v.id));
  } else if (b.t === "ev") {
    const name = clip(b.n, 60);
    if (!name) return ok;
    const type = name === "Secțiune văzută" ? "section" : "action";
    stmts.push(env.DB.prepare("INSERT INTO events (visit_id, ts, type, path, name, detail) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(v.id, now, type, path, name, clip(b.d, 160)));
    stmts.push(env.DB.prepare(`UPDATE visits SET ${type === "action" ? "actions = actions + 1, " : ""}last_seen = ? WHERE id = ?`).bind(now, v.id));
  } else {
    const e = Math.max(0, Math.min(parseInt(b.e, 10) || 0, 35 * 60 * 1000));
    stmts.push(env.DB.prepare("UPDATE visits SET engaged_ms = engaged_ms + ?, last_seen = ? WHERE id = ?").bind(e, now, v.id));
  }
  await env.DB.batch(stmts);
  return ok;
}

/* -------------------------------------------------------------- login -- */

async function adminPage(request, env) {
  const who = await currentAdmin(request, env);
  return html(who ? PANEL_HTML : LOGIN_HTML);
}

async function login(request, env, url) {
  if (!sameOrigin(request)) return json({ error: "origin" }, 403);
  let email = "";
  try { email = normEmail((await request.json()).email); } catch (e) { return json({ error: "bad" }, 400); }
  const answer = json({ ok: true }); // same answer whether the address is on the list or not
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return answer;
  if (!allowed(env).includes(email)) return answer;

  const now = Date.now();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND created > ?").bind(email, now - 3600000).first();
  if (recent && recent.n >= 5) return answer;

  const token = randomToken(32);
  await env.DB.prepare("INSERT INTO login_tokens (hash, email, expires, used, created) VALUES (?, ?, ?, 0, ?)")
    .bind(await sha256(token), email, now + TOKEN_MINUTES * 60000, now).run();
  const link = url.origin + "/admin/verify?t=" + encodeURIComponent(token);
  await sendMail(env, email, link);
  return answer;
}

async function sendMail(env, to, link) {
  const text = `Bună,\n\nAi cerut acces la panoul de admin Tanlas. Deschide linkul de mai jos în ${TOKEN_MINUTES} minute:\n\n${link}\n\nLinkul merge o singură dată. Dacă nu l-ai cerut tu, ignoră acest email.\n\nTanlas Modul`;
  const htmlBody = `<p>Bună,</p><p>Ai cerut acces la panoul de admin Tanlas. Linkul este valabil ${TOKEN_MINUTES} minute și merge o singură dată.</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#0c2b30;color:#fff;text-decoration:none;border-radius:6px">Intră în panoul de admin</a></p>
<p style="color:#666;font-size:13px">Dacă nu l-ai cerut tu, ignoră acest email.</p>`;
  if (!env.RESEND_API_KEY) { console.log("No RESEND_API_KEY; sign-in link for " + to + ": " + link); return; }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject: "Link de acces: panoul Tanlas", text, html: htmlBody }),
  });
  if (!r.ok) console.error("Resend error", r.status, await r.text());
}

function verifyPage(url) {
  const t = (url.searchParams.get("t") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
  // A button, not an automatic sign-in: mail scanners that open links do not use them up.
  return html(VERIFY_HTML.replace("{{TOKEN}}", t));
}

async function verifyUse(request, env) {
  if (!sameOrigin(request)) return html(msgPage("Cererea nu vine de pe tanlas.ch."), 403);
  const form = await request.formData();
  const t = String(form.get("t") || "");
  if (!t || t.length > 100) return html(msgPage("Linkul nu este valid."), 400);
  const h = await sha256(t);
  const now = Date.now();
  const row = await env.DB.prepare("SELECT email, expires, used FROM login_tokens WHERE hash = ?").bind(h).first();
  if (!row || row.used || row.expires < now) return html(msgPage("Linkul a expirat sau a fost folosit deja. Cere unul nou."), 400);
  const res = await env.DB.prepare("UPDATE login_tokens SET used = 1 WHERE hash = ? AND used = 0").bind(h).run();
  if (!res.meta || res.meta.changes !== 1) return html(msgPage("Linkul a fost folosit deja."), 400);
  if (!allowed(env).includes(row.email)) return html(msgPage("Această adresă nu are acces."), 403);

  const sid = randomToken(32);
  await env.DB.prepare("INSERT INTO admin_sessions (hash, email, created, expires) VALUES (?, ?, ?, ?)")
    .bind(await sha256(sid), row.email, now, now + SESSION_DAYS * 86400000).run();
  return new Response(null, {
    status: 303,
    headers: secHeaders({
      Location: "/admin",
      "Set-Cookie": `${COOKIE}=${sid}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`,
    }),
  });
}

async function logout(request, env) {
  if (!sameOrigin(request)) return json({ error: "origin" }, 403);
  const v = getCookie(request, COOKIE);
  if (v) await env.DB.prepare("DELETE FROM admin_sessions WHERE hash = ?").bind(await sha256(v)).run();
  return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
}

function msgPage(text) {
  return LOGIN_HTML.replace("<!--MSG-->", `<p class="note note--err">${text.replace(/[<>&]/g, "")}</p>`);
}

/* -------------------------------------------------------------- stats -- */

async function stats(env, url, who) {
  const days = Math.max(1, Math.min(parseInt(url.searchParams.get("days") || "7", 10) || 7, 400));
  const since = Date.now() - days * 86400000;
  const q = (sql, ...a) => env.DB.prepare(sql).bind(since, ...a);
  const [tot, perDay, countries, pages, sections, actions, refs, devices, langs, recent, live] = await env.DB.batch([
    q(`SELECT COUNT(*) AS visits, COUNT(DISTINCT visitor) AS visitors, COALESCE(SUM(pages),0) AS pageviews,
         COALESCE(AVG(engaged_ms),0) AS avg_ms, COALESCE(SUM(CASE WHEN pages <= 1 AND actions = 0 THEN 1 ELSE 0 END),0) AS bounces,
         COALESCE(SUM(CASE WHEN entry LIKE '/planer%' OR id IN (SELECT visit_id FROM events WHERE ts >= ?1 AND path LIKE '/planer%') THEN 1 ELSE 0 END),0) AS planner
       FROM visits WHERE started >= ?1`),
    q(`SELECT day, COUNT(*) AS visits, COUNT(DISTINCT visitor) AS visitors FROM visits WHERE started >= ? GROUP BY day ORDER BY day`),
    q(`SELECT COALESCE(country,'??') AS country, COUNT(*) AS visits, AVG(engaged_ms) AS avg_ms, SUM(pages) AS pages FROM visits WHERE started >= ? GROUP BY 1 ORDER BY visits DESC LIMIT 50`),
    q(`SELECT path, COUNT(*) AS views, COUNT(DISTINCT visit_id) AS visits FROM events WHERE ts >= ? AND type = 'pageview' GROUP BY path ORDER BY views DESC LIMIT 30`),
    q(`SELECT detail AS name, COUNT(DISTINCT visit_id) AS visits FROM events WHERE ts >= ? AND type = 'section' GROUP BY detail ORDER BY visits DESC`),
    q(`SELECT name, COUNT(*) AS n, COUNT(DISTINCT visit_id) AS visits FROM events WHERE ts >= ? AND type = 'action' GROUP BY name ORDER BY n DESC LIMIT 50`),
    q(`SELECT COALESCE(NULLIF(referrer,''),'(direct)') AS ref, COUNT(*) AS visits FROM visits WHERE started >= ? GROUP BY 1 ORDER BY visits DESC LIMIT 20`),
    q(`SELECT device, COUNT(*) AS visits FROM visits WHERE started >= ? GROUP BY device ORDER BY visits DESC`),
    q(`SELECT COALESCE(lang,'?') AS lang, COUNT(*) AS visits FROM visits WHERE started >= ? GROUP BY 1 ORDER BY visits DESC`),
    q(`SELECT id, started, last_seen, engaged_ms, pages, actions, country, region, device, browser, os, lang, referrer, entry, utm_source
       FROM visits WHERE started >= ? ORDER BY started DESC LIMIT 200`),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM visits WHERE last_seen >= ?`).bind(Date.now() - 5 * 60000),
  ]);
  return json({
    me: who, days,
    totals: tot.results[0], perDay: perDay.results, countries: countries.results, pages: pages.results,
    sections: sections.results, actions: actions.results, referrers: refs.results, devices: devices.results,
    langs: langs.results, recent: recent.results, live: live.results[0].n,
  });
}

async function visit(env, url) {
  const id = String(url.searchParams.get("id") || "").slice(0, 80);
  const [v, ev] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM visits WHERE id = ?").bind(id),
    env.DB.prepare("SELECT ts, type, path, name, detail FROM events WHERE visit_id = ? ORDER BY ts, id LIMIT 700").bind(id),
  ]);
  if (!v.results.length) return json({ error: "nf" }, 404);
  const out = v.results[0]; delete out.visitor;
  return json({ visit: out, events: ev.results });
}
