-- Copy of the tanlas.ch visit statistics in the Supabase project "tanlas".
-- D1 (tanlas-analytics) stays the source of truth. The tanlas-admin Worker
-- pushes new and changed rows here from the server, so visitors' browsers
-- never contact Supabase. Every call needs the shared SUPABASE_SYNC_SECRET;
-- only its SHA-256 hash is stored (tma.sync_state.secret_hash). The tma
-- schema is not exposed through the API and every table has RLS on with no
-- policies. The daily cron removes rows older than RETENTION_DAYS here too.
-- Not copied: salts, login_tokens, admin_sessions.
-- The Supabase linter flags the public SECURITY DEFINER functions as callable
-- by anon: that is intended, each one refuses calls without the secret.

create schema if not exists tma;
revoke all on schema tma from public, anon, authenticated;

create table if not exists tma.visits (
  id text primary key, day text not null, visitor text not null,
  started bigint not null, last_seen bigint not null, engaged_ms bigint not null default 0,
  pages integer not null default 0, actions integer not null default 0,
  country text, region text, device text, browser text, os text, lang text,
  referrer text, entry text, utm_source text, utm_campaign text,
  synced_at timestamptz not null default now());
create index if not exists visits_started on tma.visits (started);
create table if not exists tma.events (
  id bigint primary key, visit_id text not null, ts bigint not null, type text not null,
  path text, name text, detail text, synced_at timestamptz not null default now());
create index if not exists events_ts on tma.events (ts);
create table if not exists tma.sync_state (
  id integer primary key check (id = 1), secret_hash text, last_claim timestamptz,
  cursor_ms bigint not null default 0, last_ok timestamptz, last_counts jsonb);
insert into tma.sync_state (id) values (1) on conflict do nothing;

alter table tma.visits enable row level security;
alter table tma.events enable row level security;
alter table tma.sync_state enable row level security;

create or replace function tma.check_secret(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or length(p_secret) < 32 or not exists (
    select 1 from tma.sync_state
    where id = 1 and secret_hash is not null
      and secret_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- One caller per interval (at least 60 seconds) gets the cursor: the time in
-- ms from which rows changed since the last complete copy. Others get null.
create or replace function public.tanlas_sync_claim(p_secret text, p_interval_seconds integer default 600) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c bigint;
begin
  perform tma.check_secret(p_secret);
  update tma.sync_state set last_claim = now()
  where id = 1 and (last_claim is null
    or last_claim < now() - make_interval(secs => greatest(coalesce(p_interval_seconds, 600), 60)))
  returning cursor_ms into c;
  return c;
end $$;

create or replace function public.tanlas_sync_push(p_secret text, p_table text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer := 0;
begin
  perform tma.check_secret(p_secret);
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'rows must be an array' using errcode = '22023';
  end if;
  case p_table
  when 'visits' then
    insert into tma.visits (id, day, visitor, started, last_seen, engaged_ms, pages, actions, country, region,
      device, browser, os, lang, referrer, entry, utm_source, utm_campaign, synced_at)
    select id, day, visitor, started, last_seen, engaged_ms, pages, actions, country, region,
      device, browser, os, lang, referrer, entry, utm_source, utm_campaign, now()
    from jsonb_populate_recordset(null::tma.visits, p_rows)
    on conflict (id) do update set day = excluded.day, visitor = excluded.visitor, started = excluded.started,
      last_seen = excluded.last_seen, engaged_ms = excluded.engaged_ms, pages = excluded.pages,
      actions = excluded.actions, country = excluded.country, region = excluded.region, device = excluded.device,
      browser = excluded.browser, os = excluded.os, lang = excluded.lang, referrer = excluded.referrer,
      entry = excluded.entry, utm_source = excluded.utm_source, utm_campaign = excluded.utm_campaign,
      synced_at = now();
  when 'events' then
    insert into tma.events (id, visit_id, ts, type, path, name, detail, synced_at)
    select id, visit_id, ts, type, path, name, detail, now()
    from jsonb_populate_recordset(null::tma.events, p_rows)
    on conflict (id) do update set visit_id = excluded.visit_id, ts = excluded.ts, type = excluded.type,
      path = excluded.path, name = excluded.name, detail = excluded.detail, synced_at = now();
  else
    raise exception 'unknown table' using errcode = '22023';
  end case;
  get diagnostics n = row_count;
  return n;
end $$;

-- Records a complete copy: the next one starts from p_cursor_ms.
create or replace function public.tanlas_sync_done(p_secret text, p_cursor_ms bigint, p_counts jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform tma.check_secret(p_secret);
  update tma.sync_state set cursor_ms = greatest(coalesce(p_cursor_ms, 0), 0), last_ok = now(), last_counts = p_counts
  where id = 1;
end $$;

-- Same retention as D1: removes visits started and events before p_cut_ms.
create or replace function public.tanlas_sync_prune(p_secret text, p_cut_ms bigint) returns integer
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer;
begin
  perform tma.check_secret(p_secret);
  delete from tma.events where ts < p_cut_ms;
  get diagnostics a = row_count;
  delete from tma.visits where started < p_cut_ms;
  get diagnostics b = row_count;
  return a + b;
end $$;

revoke all on function tma.check_secret(text) from public, anon, authenticated;
revoke all on function public.tanlas_sync_claim(text, integer) from public, authenticated;
revoke all on function public.tanlas_sync_push(text, text, jsonb) from public, authenticated;
revoke all on function public.tanlas_sync_done(text, bigint, jsonb) from public, authenticated;
revoke all on function public.tanlas_sync_prune(text, bigint) from public, authenticated;
grant execute on function public.tanlas_sync_claim(text, integer) to anon;
grant execute on function public.tanlas_sync_push(text, text, jsonb) to anon;
grant execute on function public.tanlas_sync_done(text, bigint, jsonb) to anon;
grant execute on function public.tanlas_sync_prune(text, bigint) to anon;
