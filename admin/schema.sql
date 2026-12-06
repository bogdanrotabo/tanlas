-- Tanlas admin: visits, events, login. No IP address and no cookie id is stored
-- for visitors: a visit is keyed by a hash of (daily salt, IP, user agent), and
-- the salt is replaced every day, so a hash cannot be traced back or joined
-- across days.

CREATE TABLE IF NOT EXISTS salts (
  day   TEXT PRIMARY KEY,          -- YYYY-MM-DD (UTC)
  salt  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS visits (
  id          TEXT PRIMARY KEY,    -- hash(day salt, ip, ua) + start minute bucket
  day         TEXT NOT NULL,
  visitor     TEXT NOT NULL,       -- hash(day salt, ip, ua): same person on the same day
  started     INTEGER NOT NULL,    -- ms
  last_seen   INTEGER NOT NULL,    -- ms
  engaged_ms  INTEGER NOT NULL DEFAULT 0,
  pages       INTEGER NOT NULL DEFAULT 0,
  actions     INTEGER NOT NULL DEFAULT 0,
  country     TEXT,                -- ISO code from Cloudflare
  region      TEXT,
  device      TEXT,                -- mobile | tablet | desktop
  browser     TEXT,
  os          TEXT,
  lang        TEXT,                -- site language shown
  referrer    TEXT,                -- host only
  entry       TEXT,
  utm_source  TEXT,
  utm_campaign TEXT
);
CREATE INDEX IF NOT EXISTS visits_started ON visits(started);
CREATE INDEX IF NOT EXISTS visits_day ON visits(day);

CREATE TABLE IF NOT EXISTS events (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id TEXT NOT NULL,
  ts       INTEGER NOT NULL,
  type     TEXT NOT NULL,          -- pageview | action | section
  path     TEXT,
  name     TEXT,
  detail   TEXT
);
CREATE INDEX IF NOT EXISTS events_visit ON events(visit_id, ts);
CREATE INDEX IF NOT EXISTS events_ts ON events(ts);

CREATE TABLE IF NOT EXISTS login_tokens (
  hash     TEXT PRIMARY KEY,       -- sha256 of the token; the token itself is only in the email
  email    TEXT NOT NULL,
  expires  INTEGER NOT NULL,
  used     INTEGER NOT NULL DEFAULT 0,
  created  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_tokens_email ON login_tokens(email, created);

CREATE TABLE IF NOT EXISTS admin_sessions (
  hash     TEXT PRIMARY KEY,       -- sha256 of the cookie value
  email    TEXT NOT NULL,
  created  INTEGER NOT NULL,
  expires  INTEGER NOT NULL
);
