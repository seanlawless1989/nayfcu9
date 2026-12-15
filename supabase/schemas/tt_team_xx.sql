-- Team schema tt_team_xx: run in the SQL Editor of the shared project. Made by tools/team_schema_sql.py.
create schema if not exists tt_team_xx;
grant usage on schema tt_team_xx to anon, authenticated, service_role;
alter default privileges for role postgres in schema tt_team_xx grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema tt_team_xx grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema tt_team_xx grant all on functions to anon, authenticated, service_role;

-- ===================== 1_schema.sql =====================
-- Newton Aycliffe U9s: database setup. Paste into Supabase > SQL Editor and click Run.

create table if not exists tt_team_xx.players (
  id      text primary key,
  name    text not null,
  num     integer,
  current boolean not null default true
);

create table if not exists tt_team_xx.matches (
  id         text primary key,
  date       date not null,
  opp        text default '',
  ha         text default '',          -- H, A or N
  venue      text default '',
  comp       text default '',          -- League, Cup, Friendly, Tournament
  ko         text default '',          -- kick-off, e.g. 10:15
  us         integer,                  -- our goals
  them       integer,                  -- their goals
  potm       text,                     -- player of the match
  played     jsonb not null default '{}'::jsonb,  -- {"Daisy": 3, "Chloe": 0} = played, with goals
  apps       boolean not null default true,       -- false = appearances weren't recorded
  notes      text default '',
  check_note text default '',
  assists jsonb not null default '{}'::jsonb,
  updated    timestamptz not null default now()
);

-- Coaches who may add and edit matches. Add each coach's email (lower case).
create table if not exists tt_team_xx.coaches (
  email text primary key
);

alter table tt_team_xx.players enable row level security;
alter table tt_team_xx.matches enable row level security;
alter table tt_team_xx.coaches enable row level security;

create or replace function tt_team_xx.is_coach() returns boolean
language sql stable security definer set search_path = tt_team_xx as $$
  select exists (select 1 from tt_team_xx.coaches where email = lower(auth.jwt() ->> 'email'));
$$;

-- Everyone (including parents who aren't signed in) can read results and the squad.
-- To make the site coaches-only, change "to anon, authenticated using (true)" to "to authenticated using (tt_team_xx.is_coach())".
drop policy if exists "read players" on tt_team_xx.players;
create policy "read players" on tt_team_xx.players for select to anon, authenticated using (true);
drop policy if exists "read matches" on tt_team_xx.matches;
create policy "read matches" on tt_team_xx.matches for select to anon, authenticated using (true);

-- Only coaches can change anything.
drop policy if exists "coaches write players" on tt_team_xx.players;
create policy "coaches write players" on tt_team_xx.players for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
drop policy if exists "coaches write matches" on tt_team_xx.matches;
create policy "coaches write matches" on tt_team_xx.matches for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());

-- A signed-in coach can see their own row (the site uses this to show the coach tools).
drop policy if exists "see own coach row" on tt_team_xx.coaches;
create policy "see own coach row" on tt_team_xx.coaches for select to authenticated using (email = lower(auth.jwt() ->> 'email'));

-- >>> Change this to your email, then run. Add a line per coach.

-- Only emails on the coaches list can create a sign-in account.

-- Added 2026-10: assists per player, e.g. {"Lydia": 1}. Safe to re-run on an existing database.
alter table tt_team_xx.matches add column if not exists assists jsonb not null default '{}'::jsonb;
alter table tt_team_xx.matches add column if not exists postponed boolean not null default false;

-- Added 2026-10: tournaments (games link to one via matches.tournament_id) and an honours board.
alter table tt_team_xx.matches add column if not exists tournament_id text;
alter table tt_team_xx.matches add column if not exists stage text default '';   -- Group stage, Semi final, Final...
create table if not exists tt_team_xx.tournaments(
  id text primary key, name text not null default '', date date, venue text default '',
  potm text,                    -- player of the tournament
  trophy text default '',       -- Winners, Runners-up, ... blank = none
  notes text default '', updated timestamptz not null default now());
create table if not exists tt_team_xx.honours(
  id text primary key, date date, title text not null default '', achievement text default '', notes text default '', updated timestamptz not null default now());
-- Added 2026-10-19: tournaments can run over 2 or 3 days (end_date is blank for a one-day tournament).
alter table tt_team_xx.tournaments add column if not exists end_date date;
alter table tt_team_xx.tournaments drop constraint if exists tournaments_end_after_start;
alter table tt_team_xx.tournaments add constraint tournaments_end_after_start check (end_date is null or end_date >= date);
-- Added 2026-10-26: the teams entered and their groups ("" = groups not drawn yet), see 14_tournament_teams.sql.
alter table tt_team_xx.tournaments add column if not exists teams jsonb not null default '[]'::jsonb;
-- Added 2026-10-31: the squad picked for the whole tournament, see 15_tournament_squad.sql.
alter table tt_team_xx.tournaments add column if not exists squad jsonb;
-- Added 2026-11-01: one report for the whole tournament, see 23_tournament_report.sql.
alter table tt_team_xx.tournaments add column if not exists report text;
-- Added 2026-11-08: details for parents (meet time, kit, what to bring...), see 35_tournament_details.sql.
alter table tt_team_xx.tournaments add column if not exists matchday jsonb;
alter table tt_team_xx.tournaments enable row level security;
alter table tt_team_xx.honours enable row level security;
drop policy if exists "read tournaments" on tt_team_xx.tournaments;
create policy "read tournaments" on tt_team_xx.tournaments for select to anon, authenticated using (true);
drop policy if exists "coaches write tournaments" on tt_team_xx.tournaments;
create policy "coaches write tournaments" on tt_team_xx.tournaments for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
drop policy if exists "read honours" on tt_team_xx.honours;
create policy "read honours" on tt_team_xx.honours for select to anon, authenticated using (true);
drop policy if exists "coaches write honours" on tt_team_xx.honours;
create policy "coaches write honours" on tt_team_xx.honours for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.tournaments, tt_team_xx.honours to anon, authenticated;
grant insert, update, delete on tt_team_xx.tournaments, tt_team_xx.honours to authenticated;

-- ---------- Oct 2026: playing time, keepers, availability ----------
alter table tt_team_xx.matches add column if not exists quarters jsonb default '{}'::jsonb;
alter table tt_team_xx.matches add column if not exists gk text;
alter table tt_team_xx.matches add column if not exists saves integer;

create table if not exists tt_team_xx.availability(
  match_id text not null,
  player text not null,
  status text not null check (status in ('yes','no','maybe')),
  updated timestamptz default now(),
  primary key(match_id, player)
);
alter table tt_team_xx.availability enable row level security;
-- Only coaches can see answers; parents answer through set_availability below.
drop policy if exists "coaches read availability" on tt_team_xx.availability;
create policy "coaches read availability" on tt_team_xx.availability for select using (tt_team_xx.is_coach());
drop policy if exists "coaches write availability" on tt_team_xx.availability;
create policy "coaches write availability" on tt_team_xx.availability for all using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());

create or replace function tt_team_xx.set_availability(p_match text, p_player text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if not exists (select 1 from matches where id = p_match and date >= current_date - 1) then raise exception 'unknown fixture'; end if;
  if not exists (select 1 from players where name = p_player and current) then raise exception 'unknown player'; end if;
  insert into availability(match_id, player, status, updated) values (p_match, p_player, p_status, now())
  on conflict (match_id, player) do update set status = excluded.status, updated = now();
end $$;
grant execute on function tt_team_xx.set_availability(text,text,text) to anon, authenticated;

-- Keepers per game (more than one allowed): {"Name": 1 = clean sheet, 0 = conceded}
alter table tt_team_xx.matches add column if not exists keepers jsonb default '{}'::jsonb;

-- Halves played per player {"Name": 0-2} (replaces the unused quarters column), and the squad picked before a fixture
alter table tt_team_xx.matches add column if not exists halves jsonb default '{}'::jsonb;
alter table tt_team_xx.matches add column if not exists squad jsonb;

-- Live match state, public so parents can follow: {status, half, halfStart, halfLen, form, slots, squad, events, mins}
alter table tt_team_xx.matches add column if not exists live jsonb;

-- Opposition badges, shared across the site (small PNG data URLs), public read, coach write
create table if not exists tt_team_xx.badges(key text primary key, name text, img text not null, updated timestamptz default now());
alter table tt_team_xx.badges enable row level security;
drop policy if exists "public read badges" on tt_team_xx.badges;
create policy "public read badges" on tt_team_xx.badges for select using (true);
drop policy if exists "coaches write badges" on tt_team_xx.badges;
create policy "coaches write badges" on tt_team_xx.badges for all using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());

-- Player photos: coaches only (never public)
create table if not exists tt_team_xx.player_photos(player text primary key, img text not null, updated timestamptz default now());
alter table tt_team_xx.player_photos enable row level security;
-- 2026-10-17: Sean asked for photos to be visible to everyone (they were coach-only); only coaches can add or change them.
drop policy if exists "everyone reads photos" on tt_team_xx.player_photos;
create policy "everyone reads photos" on tt_team_xx.player_photos for select using (true);
grant select on tt_team_xx.player_photos to anon;
drop policy if exists "coaches write photos" on tt_team_xx.player_photos;
create policy "coaches write photos" on tt_team_xx.player_photos for all using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select, insert, update, delete on tt_team_xx.player_photos to authenticated;

-- Website visits: one row per day (UK time), counts only, nothing about who visited.
-- views = times the site was opened; visitors = phones/computers that opened it that day (the site remembers "seen today" in the browser).
create table if not exists tt_team_xx.page_views(day date primary key, views int not null default 0, visitors int not null default 0);
alter table tt_team_xx.page_views enable row level security;
drop policy if exists "coaches read page views" on tt_team_xx.page_views;
create policy "coaches read page views" on tt_team_xx.page_views for select to authenticated using (tt_team_xx.is_coach());
grant select on tt_team_xx.page_views to authenticated;

create or replace function tt_team_xx.log_view(p_new boolean)
returns void language sql security definer set search_path = tt_team_xx as $$
  insert into page_views(day, views, visitors) values ((now() at time zone 'Europe/London')::date, 1, case when p_new then 1 else 0 end)
  on conflict (day) do update set views = page_views.views + 1, visitors = page_views.visitors + case when p_new then 1 else 0 end;
$$;
revoke execute on function tt_team_xx.log_view(boolean) from public;
grant execute on function tt_team_xx.log_view(boolean) to anon, authenticated;

-- Added 2026-10-17: match report written by a coach on the match page (public, unlike notes).
alter table tt_team_xx.matches add column if not exists report text;

-- Added 2026-10-19: match preview written by a coach before the game (public).
alter table tt_team_xx.matches add column if not exists preview text;

-- ===================== 3_notifications.sql =====================
-- Newton Aycliffe U9s: match alerts (phone notifications). Safe to re-run.
-- Families turn alerts on from the site. Each phone's push address is stored here; nothing about
-- the family or the child is stored. The "notify" edge function (supabase/functions/notify) sends them.

create table if not exists tt_team_xx.push_subs (
  endpoint   text primary key,            -- the phone's push address, issued by Google/Apple/Mozilla
  p256dh     text not null,
  auth       text not null,
  reminders  boolean not null default true,   -- kick-off reminders
  live       boolean not null default true,   -- kick-off, goals, half time, full time
  created    timestamptz not null default now(),
  last_ok    timestamptz
);
alter table tt_team_xx.push_subs enable row level security;   -- no policies: only the edge function can read it

-- What has already been sent for each match, so nobody gets the same alert twice.
create table if not exists tt_team_xx.push_log (
  match_id  text primary key,
  last_at   bigint not null default 0,    -- "at" (ms) of the newest live event already sent
  reminded  boolean not null default false
);
alter table tt_team_xx.push_log enable row level security;

-- The match-alerts key pair. The public half is also in docs/config.js; the private half must never leave the database.
-- Fill it in once with a fresh pair (npx web-push generate-vapid-keys); left empty here on purpose.
create table if not exists tt_team_xx.push_keys (
  id          int primary key default 1 check (id = 1),
  public_key  text not null,
  private_key text not null
);
alter table tt_team_xx.push_keys enable row level security;   -- no policies: only the edge function can read it
revoke all on tt_team_xx.push_keys from anon, authenticated;

-- Parents (not signed in) turn alerts on and off through these two functions.
create or replace function tt_team_xx.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_reminders boolean, p_live boolean)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare host text := substring(p_endpoint from '^https://([^/:]+)/');
begin
  if host is null or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100
     or not (host = 'fcm.googleapis.com' or host like '%.push.services.mozilla.com' or host = 'web.push.apple.com'
             or host like '%.push.apple.com' or host like '%.notify.windows.com') then
    raise exception 'Not a push address';
  end if;
  insert into tt_team_xx.push_subs (endpoint, p256dh, auth, reminders, live)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_reminders, true), coalesce(p_live, true))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
    reminders = excluded.reminders, live = excluded.live;
end $$;

create or replace function tt_team_xx.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = tt_team_xx as $$
  delete from tt_team_xx.push_subs where endpoint = p_endpoint;
$$;

revoke all on function tt_team_xx.push_subscribe(text, text, text, boolean, boolean) from public;
revoke all on function tt_team_xx.push_unsubscribe(text) from public;
grant execute on function tt_team_xx.push_subscribe(text, text, text, boolean, boolean) to anon, authenticated;
grant execute on function tt_team_xx.push_unsubscribe(text) to anon, authenticated;

-- Used by the edge function to claim a batch of live events before sending, so two calls
-- at the same moment can't both send the same goal.
create or replace function tt_team_xx.push_claim_events(p_match text, p_from bigint, p_to bigint)
returns boolean language plpgsql security definer set search_path = tt_team_xx as $$
begin
  insert into tt_team_xx.push_log (match_id, last_at) values (p_match, 0) on conflict do nothing;
  update tt_team_xx.push_log set last_at = p_to where match_id = p_match and last_at = p_from;
  return found;
end $$;

-- Kick-off reminders go at 10 and 2 minutes before; reminders_sent records which have gone for each match.
alter table tt_team_xx.push_log add column if not exists reminders_sent int[] not null default '{}';
drop function if exists tt_team_xx.push_claim_reminder(text);
create or replace function tt_team_xx.push_claim_reminder(p_match text, p_mins int)
returns boolean language plpgsql security definer set search_path = tt_team_xx as $$
begin
  insert into tt_team_xx.push_log (match_id) values (p_match) on conflict do nothing;
  update tt_team_xx.push_log set reminders_sent = reminders_sent || p_mins
    where match_id = p_match and not (p_mins = any(reminders_sent));
  return found;
end $$;
revoke all on function tt_team_xx.push_claim_events(text, bigint, bigint) from public, anon, authenticated;
-- Squad and player-of-the-match alerts: what was last sent for each match, so a re-save only alerts when it changed.
alter table tt_team_xx.push_log add column if not exists squad_sent jsonb;
alter table tt_team_xx.push_log add column if not exists potm_sent text;
-- 0 = already sent as it is, 1 = first time, 2 = changed since it was sent
create or replace function tt_team_xx.push_claim_squad(p_match text, p_squad jsonb)
returns int language plpgsql security definer set search_path = tt_team_xx as $$
declare prev jsonb;
begin
  insert into tt_team_xx.push_log (match_id) values (p_match) on conflict do nothing;
  select squad_sent into prev from tt_team_xx.push_log where match_id = p_match for update;
  if prev is not distinct from p_squad then return 0; end if;
  update tt_team_xx.push_log set squad_sent = p_squad where match_id = p_match;
  return case when prev is null then 1 else 2 end;
end $$;
create or replace function tt_team_xx.push_claim_potm(p_match text, p_potm text)
returns boolean language plpgsql security definer set search_path = tt_team_xx as $$
begin
  insert into tt_team_xx.push_log (match_id) values (p_match) on conflict do nothing;
  update tt_team_xx.push_log set potm_sent = p_potm where match_id = p_match and potm_sent is distinct from p_potm;
  return found;
end $$;
revoke all on function tt_team_xx.push_claim_squad(text, jsonb) from public, anon, authenticated;
revoke all on function tt_team_xx.push_claim_potm(text, text) from public, anon, authenticated;

revoke all on function tt_team_xx.push_claim_reminder(text, int) from public, anon, authenticated;


-- ===================== 4_gallery_training.sql =====================
-- Added 2026-10-17: photo gallery, training info and the calendar feed. Safe to re-run.

-- ---------- Photo gallery ----------
-- Coaches upload match-day photos against a game; everyone can see them (parents' photo consent confirmed 17 Oct 2026).
-- The files live in the public "gallery" storage bucket: <match id>/<photo id>.jpg plus a small <photo id>_t.jpg thumbnail.
-- The site re-draws every photo before upload, which also strips location data from phone pictures.
create table if not exists tt_team_xx.match_photos(
  id       uuid primary key default gen_random_uuid(),
  match_id text not null,            -- matches.id (no foreign key, so live-match saves never wait on it)
  path     text not null,            -- full size, in the gallery bucket
  thumb    text not null,            -- thumbnail, in the gallery bucket
  caption  text default '',
  w int, h int,
  created  timestamptz not null default now()
);
create index if not exists match_photos_match on tt_team_xx.match_photos(match_id);
alter table tt_team_xx.match_photos enable row level security;
drop policy if exists "everyone reads match photos" on tt_team_xx.match_photos;
create policy "everyone reads match photos" on tt_team_xx.match_photos for select using (true);
drop policy if exists "coaches write match photos" on tt_team_xx.match_photos;
create policy "coaches write match photos" on tt_team_xx.match_photos for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.match_photos to anon, authenticated;
grant insert, update, delete on tt_team_xx.match_photos to authenticated;
revoke insert, update, delete, truncate on tt_team_xx.match_photos from anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tt_team_xx-gallery', 'tt_team_xx-gallery', true, 5242880, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];
drop policy if exists "tt_team_xx coaches upload gallery" on storage.objects;
create policy "tt_team_xx coaches upload gallery" on storage.objects for insert to authenticated with check (bucket_id = 'tt_team_xx-gallery' and tt_team_xx.is_coach());
drop policy if exists "tt_team_xx coaches see gallery" on storage.objects;
create policy "tt_team_xx coaches see gallery" on storage.objects for select to authenticated using (bucket_id = 'tt_team_xx-gallery' and tt_team_xx.is_coach());
drop policy if exists "tt_team_xx coaches delete gallery" on storage.objects;
create policy "tt_team_xx coaches delete gallery" on storage.objects for delete to authenticated using (bucket_id = 'tt_team_xx-gallery' and tt_team_xx.is_coach());

-- ---------- Training ----------
-- One row, shown on the Training page and added to the calendar feed every week until "until".
create table if not exists tt_team_xx.training(
  id      int primary key default 1 check (id = 1),
  day     text not null default 'Wednesday',
  start   text not null default '18:00',
  finish  text not null default '19:00',
  venue   text default '',
  kit     text default '',
  notes   text default '',
  until   date,                      -- last session in this pattern (blank = no end)
  off     date[] not null default '{}', -- weeks with no training
  updated timestamptz not null default now()
);
alter table tt_team_xx.training enable row level security;
drop policy if exists "everyone reads training" on tt_team_xx.training;
create policy "everyone reads training" on tt_team_xx.training for select using (true);
drop policy if exists "coaches write training" on tt_team_xx.training;
create policy "coaches write training" on tt_team_xx.training for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.training to anon, authenticated;
grant insert, update on tt_team_xx.training to authenticated;
revoke insert, update, delete, truncate on tt_team_xx.training from anon;

insert into tt_team_xx.training (id) values (1) on conflict (id) do nothing;   -- coaches fill this in on the Training page

-- ---------- Calendar feed ----------
-- The "calendar" edge function (supabase/functions/calendar) reads matches, tournaments and training with the
-- public key and serves them as an .ics feed that phones subscribe to. It runs with verify_jwt off because
-- calendar apps can't send a key; it only reads data that is already tt_team_xx.

-- ===================== 5_help_requests.sql =====================
-- Added 2026-10-17: "Help and changes" requests from coaches. Safe to re-run.
-- Coaches send a request from the site's Help page. A scheduled Claude task reads new rows,
-- makes small data fixes itself, opens a pull request for code changes, and writes the answer
-- back into "reply" so the coach sees it on the same page. Big, unclear or destructive asks wait for Sean.
create table if not exists tt_team_xx.help_requests(
  id         uuid primary key default gen_random_uuid(),
  created    timestamptz not null default now(),
  email      text not null default lower(auth.jwt() ->> 'email'),   -- the coach who sent it
  kind       text not null default 'change' check (kind in ('fix','change','question','problem')),
  body       text not null check (length(body) between 3 and 4000),
  page       text default '',          -- which part of the site they were on
  screenshot text,                     -- optional small JPEG data URL (the site shrinks it first)
  status     text not null default 'new' check (status in ('new','working','waiting','done','declined')),
  reply      text default '',          -- Claude's or Sean's answer, shown to coaches
  link       text default '',          -- pull request or page to look at, if any
  updated    timestamptz not null default now()
);
create index if not exists help_requests_status on tt_team_xx.help_requests(status, created);
alter table tt_team_xx.help_requests enable row level security;

-- Coaches see every request (they run the team together) and can add their own.
-- Only the database owner (the scheduled task, or Sean in the dashboard) changes status and replies.
drop policy if exists "coaches read help" on tt_team_xx.help_requests;
create policy "coaches read help" on tt_team_xx.help_requests for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches add help" on tt_team_xx.help_requests;
create policy "coaches add help" on tt_team_xx.help_requests for insert to authenticated
  with check (tt_team_xx.is_coach() and email = lower(auth.jwt() ->> 'email') and status = 'new' and coalesce(reply,'') = '' and coalesce(link,'') = '');
revoke all on tt_team_xx.help_requests from anon;
grant select, insert on tt_team_xx.help_requests to authenticated;
revoke update, delete, truncate on tt_team_xx.help_requests from authenticated;

-- ===================== 6_match_updated.sql =====================
-- Keep matches.updated current on every change, so the calendar feed (supabase/functions/calendar) can tell
-- phones which games changed (LAST-MODIFIED and SEQUENCE). Before this, "updated" stayed at the insert time.
create or replace function tt_team_xx.touch_updated() returns trigger language plpgsql set search_path = '' as $$
begin new.updated := now(); return new; end $$;

drop trigger if exists matches_touch_updated on tt_team_xx.matches;
create trigger matches_touch_updated before update on tt_team_xx.matches
  for each row when (old.* is distinct from new.*) execute function tt_team_xx.touch_updated();

-- ===================== 7_team_setup.sql =====================
-- Added 2026-10-19: Team setup, filled in by a coach on the site instead of editing team.js. Safe to re-run.
-- The site reads team_settings on load and lays it over docs/team.js, so a coach's answers show straight away.
-- A new team's row starts with ready = false: visitors see "being set up" until a coach finishes setup,
-- including the welfare officer's sign-off. With no row at all (Newton Aycliffe), the site just uses team.js.

-- ---------- What the site looks like ----------
create table if not exists tt_team_xx.team_settings(
  id         int primary key default 1 check (id = 1),
  settings   jsonb not null default '{}'::jsonb,   -- same shape as TEAM in team.js (name, colours, crest as a data URL, kits...)
  ready      boolean not null default false,       -- false: only coaches see the site
  updated    timestamptz not null default now(),
  updated_by text default ''
);
alter table tt_team_xx.team_settings enable row level security;
drop policy if exists "everyone reads team settings" on tt_team_xx.team_settings;
create policy "everyone reads team settings" on tt_team_xx.team_settings for select using (true);
drop policy if exists "coaches write team settings" on tt_team_xx.team_settings;
create policy "coaches write team settings" on tt_team_xx.team_settings for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.team_settings to anon, authenticated;
grant insert, update on tt_team_xx.team_settings to authenticated;
revoke insert, update, delete, truncate on tt_team_xx.team_settings from anon;

-- ---------- Welfare sign-off and terms (coaches only, never public) ----------
create table if not exists tt_team_xx.team_signoff(
  id               int primary key default 1 check (id = 1),
  welfare_name     text not null default '',
  welfare_email    text not null default '',
  public_scores    boolean not null default false,
  welfare_agreed   boolean not null default false,   -- the welfare officer has read how children's details are handled and agreed
  terms_agreed     boolean not null default false,
  dpa_agreed       boolean not null default false,   -- data processing agreement: the club is the controller
  agreed_by        text not null default '',          -- name and role of the person agreeing for the club
  coach_email      text not null default lower(auth.jwt() ->> 'email'),
  agreed_at        timestamptz not null default now()
);
alter table tt_team_xx.team_signoff enable row level security;
drop policy if exists "coaches read signoff" on tt_team_xx.team_signoff;
create policy "coaches read signoff" on tt_team_xx.team_signoff for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches write signoff" on tt_team_xx.team_signoff;
create policy "coaches write signoff" on tt_team_xx.team_signoff for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.team_signoff from anon;
grant select, insert, update on tt_team_xx.team_signoff to authenticated;

-- ---------- Coaches can manage the coach list from the site ----------
create or replace function tt_team_xx.list_coaches() returns setof text
language sql stable security definer set search_path = tt_team_xx as $$
  select email from tt_team_xx.coaches where tt_team_xx.is_coach() order by email;
$$;
create or replace function tt_team_xx.add_coach(new_email text) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can add coaches'; end if;
  if coalesce(new_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That doesn''t look like an email address'; end if;
  insert into tt_team_xx.coaches (email) values (lower(trim(new_email))) on conflict do nothing;
end $$;
create or replace function tt_team_xx.remove_coach(old_email text) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can remove coaches'; end if;
  if lower(old_email) = lower(auth.jwt() ->> 'email') then raise exception 'You can''t remove yourself'; end if;
  delete from tt_team_xx.coaches where email = lower(old_email);
end $$;
revoke execute on function tt_team_xx.list_coaches(), tt_team_xx.add_coach(text), tt_team_xx.remove_coach(text) from public, anon;
grant execute on function tt_team_xx.list_coaches(), tt_team_xx.add_coach(text), tt_team_xx.remove_coach(text) to authenticated;

insert into tt_team_xx.team_settings (id, ready) values (1, false) on conflict (id) do nothing;

-- ===================== 8_multi_day_tournaments.sql =====================
-- Tournaments that run over 2 or 3 days. A tournament runs from "date" (the first day) to "end_date" (the last
-- day); end_date stays blank for a one-day tournament. Each game keeps its own date, which falls on one of the days.
-- The calendar feed (supabase/functions/calendar) reads end_date, so run this before deploying that function.
alter table tt_team_xx.tournaments add column if not exists end_date date;
alter table tt_team_xx.tournaments drop constraint if exists tournaments_end_after_start;
alter table tt_team_xx.tournaments add constraint tournaments_end_after_start check (end_date is null or end_date >= date);

-- ===================== 9_matchday_and_more.sql =====================
-- Added 2026-10-19: matchday details, postponement alerts, alert choices, training attendance and parent votes.
-- Safe to re-run. Run it once on every team's database (SQL editor), then redeploy the notify edge function.

-- ---------- Matchday details on each fixture ----------
-- {"meet": "09:45", "kit": "home" (a key of TEAM.kits) or "Training kit", "pitch": "3", "postcode": "DL1 4PZ"}
-- The postcode is only used on the parent's phone for directions and the kick-off weather forecast.
alter table tt_team_xx.matches add column if not exists matchday jsonb;

-- ---------- "Postponed" alert, sent once when a coach marks an upcoming game postponed ----------
alter table tt_team_xx.push_log add column if not exists postponed_sent boolean not null default false;
create or replace function tt_team_xx.push_claim_postponed(p_match text, p_postponed boolean)
returns boolean language plpgsql security definer set search_path = tt_team_xx as $$
begin
  insert into tt_team_xx.push_log (match_id) values (p_match) on conflict do nothing;
  if not p_postponed then  -- back on: a later postponement can alert again
    update tt_team_xx.push_log set postponed_sent = false where match_id = p_match; return false;
  end if;
  update tt_team_xx.push_log set postponed_sent = true where match_id = p_match and not postponed_sent;
  return found;
end $$;
revoke all on function tt_team_xx.push_claim_postponed(text, boolean) from public, anon, authenticated;

-- ---------- Alert choices per phone ----------
-- reminders (squad, kick-off, postponed) and live (everything on match day) were already there.
-- goals: just the goals. results: full time and player of the match. "live" still covers both.
alter table tt_team_xx.push_subs add column if not exists goals boolean not null default false;
alter table tt_team_xx.push_subs add column if not exists results boolean not null default false;
create or replace function tt_team_xx.push_subscribe2(p_endpoint text, p_p256dh text, p_auth text, p_reminders boolean, p_live boolean, p_goals boolean, p_results boolean)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
begin
  perform tt_team_xx.push_subscribe(p_endpoint, p_p256dh, p_auth, p_reminders, p_live);  -- checks it's a real push address
  update tt_team_xx.push_subs set goals = coalesce(p_goals, false), results = coalesce(p_results, false) where endpoint = p_endpoint;
end $$;
revoke all on function tt_team_xx.push_subscribe2(text, text, text, boolean, boolean, boolean, boolean) from public;
grant execute on function tt_team_xx.push_subscribe2(text, text, text, boolean, boolean, boolean, boolean) to anon, authenticated;

-- ---------- Training attendance (coaches only) ----------
-- One row per player who came to a session. Shown to coaches next to playing time, never to parents.
create table if not exists tt_team_xx.training_attendance(
  day     date not null,
  player  text not null,
  updated timestamptz not null default now(),
  primary key(day, player)
);
alter table tt_team_xx.training_attendance enable row level security;
drop policy if exists "coaches read attendance" on tt_team_xx.training_attendance;
create policy "coaches read attendance" on tt_team_xx.training_attendance for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches write attendance" on tt_team_xx.training_attendance;
create policy "coaches write attendance" on tt_team_xx.training_attendance for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select, insert, update, delete on tt_team_xx.training_attendance to authenticated;
revoke all on tt_team_xx.training_attendance from anon;

-- ---------- Parent votes: goal of the month, players' player of the season ----------
-- Coaches open a vote with a list of choices (first names only). Each phone gets one vote, using a random id kept
-- on that phone; nothing about the parent is stored. Totals are shown to coaches, and to everyone once the vote closes.
create table if not exists tt_team_xx.polls(
  id       text primary key,
  kind     text not null default 'other',        -- gotm, potss or other
  title    text not null,
  options  jsonb not null default '[]'::jsonb,   -- ["Jack v Meadow Park (23')", ...]
  closes   timestamptz,                           -- voting stops then (blank = until a coach closes it)
  closed   boolean not null default false,
  created  timestamptz not null default now()
);
alter table tt_team_xx.polls enable row level security;
drop policy if exists "everyone reads polls" on tt_team_xx.polls;
create policy "everyone reads polls" on tt_team_xx.polls for select using (true);
drop policy if exists "coaches write polls" on tt_team_xx.polls;
create policy "coaches write polls" on tt_team_xx.polls for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.polls to anon, authenticated;
grant insert, update, delete on tt_team_xx.polls to authenticated;

create table if not exists tt_team_xx.poll_votes(
  poll_id text not null,
  voter   text not null,      -- a random id made on the phone
  choice  int  not null,
  updated timestamptz not null default now(),
  primary key(poll_id, voter)
);
alter table tt_team_xx.poll_votes enable row level security;   -- no policies: votes only go in through cast_vote
revoke all on tt_team_xx.poll_votes from anon, authenticated;

create or replace function tt_team_xx.cast_vote(p_poll text, p_voter text, p_choice int)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare p tt_team_xx.polls;
begin
  select * into p from tt_team_xx.polls where id = p_poll;
  if p.id is null or p.closed or (p.closes is not null and p.closes < now()) then raise exception 'This vote has closed'; end if;
  if p_choice < 0 or p_choice >= jsonb_array_length(p.options) then raise exception 'bad choice'; end if;
  if length(p_voter) < 16 or length(p_voter) > 64 then raise exception 'bad voter'; end if;
  insert into tt_team_xx.poll_votes(poll_id, voter, choice) values (p_poll, p_voter, p_choice)
  on conflict (poll_id, voter) do update set choice = excluded.choice, updated = now();
end $$;
grant execute on function tt_team_xx.cast_vote(text, text, int) to anon, authenticated;

-- totals per choice: coaches any time, everyone else once the vote has closed
create or replace function tt_team_xx.poll_totals(p_poll text)
returns table(choice int, votes bigint) language sql security definer set search_path = tt_team_xx as $$
  select v.choice, count(*) from tt_team_xx.poll_votes v join tt_team_xx.polls p on p.id = v.poll_id
  where v.poll_id = p_poll and (tt_team_xx.is_coach() or p.closed or (p.closes is not null and p.closes < now()))
  group by v.choice;
$$;
grant execute on function tt_team_xx.poll_totals(text) to anon, authenticated;

-- ---------- Sponsor report (coaches only) ----------
-- One row each time a coach saves or copies a matchday graphic, with the sponsors drawn on it.
-- Put next to website visits (page_views) it shows a sponsor how often they were seen.
create table if not exists tt_team_xx.post_log(
  id       bigint generated always as identity primary key,
  day      date not null default (now() at time zone 'Europe/London')::date,
  kind     text not null,                         -- squad, ft, potm, month, ms
  sponsors text[] not null default '{}',
  created  timestamptz not null default now()
);
alter table tt_team_xx.post_log enable row level security;
drop policy if exists "coaches read post log" on tt_team_xx.post_log;
create policy "coaches read post log" on tt_team_xx.post_log for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches add to post log" on tt_team_xx.post_log;
create policy "coaches add to post log" on tt_team_xx.post_log for insert to authenticated with check (tt_team_xx.is_coach());
grant select, insert on tt_team_xx.post_log to authenticated;
revoke all on tt_team_xx.post_log from anon;

-- ===================== 10_parent_login.sql =====================
-- Added 2026-10-21: parent login with family codes. Safe to re-run.
-- Each player gets a private family code from the coach. A parent types it once on the site's Parents page; the
-- phone gets an anonymous Supabase sign-in (no email, no name) linked to that child. Signed-in parents answer
-- availability for their own children only, and each family gets one vote. Nothing about the parent is stored.
-- Also tick Authentication > Sign In / Providers > "Allow anonymous sign-ins" in the Supabase dashboard.

-- ---------- Anonymous sign-ins are allowed; email sign-ins are still coaches only ----------

-- ---------- Team switch: once codes are handed out, a coach turns "parents must sign in" on ----------
create table if not exists tt_team_xx.parent_settings(
  id       int primary key default 1 check (id = 1),
  required boolean not null default false   -- true: availability and votes need a family code
);
insert into tt_team_xx.parent_settings (id) values (1) on conflict do nothing;
alter table tt_team_xx.parent_settings enable row level security;
drop policy if exists "everyone reads parent settings" on tt_team_xx.parent_settings;
create policy "everyone reads parent settings" on tt_team_xx.parent_settings for select using (true);
drop policy if exists "coaches change parent settings" on tt_team_xx.parent_settings;
create policy "coaches change parent settings" on tt_team_xx.parent_settings for update to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.parent_settings to anon, authenticated;
grant update on tt_team_xx.parent_settings to authenticated;

-- ---------- One family code per player (coaches only) ----------
create table if not exists tt_team_xx.family_codes(
  player_id text primary key references tt_team_xx.players(id) on delete cascade,
  code      text not null unique,   -- six letters and numbers, e.g. 7K3M9Q, shown as 7K3-M9Q
  created   timestamptz not null default now()
);
alter table tt_team_xx.family_codes enable row level security;   -- no policies: coaches use family_overview()
revoke all on tt_team_xx.family_codes from anon, authenticated;

-- ---------- Which phone belongs to which child ----------
create table if not exists tt_team_xx.parent_links(
  uid       uuid not null references auth.users(id) on delete cascade,   -- the phone's anonymous sign-in
  player_id text not null references tt_team_xx.players(id) on delete cascade,
  linked    timestamptz not null default now(),
  primary key(uid, player_id)
);
alter table tt_team_xx.parent_links enable row level security;   -- no policies: everything goes through the functions below
revoke all on tt_team_xx.parent_links from anon, authenticated;

-- wrong codes, so nobody can guess their way in: five tries an hour per phone
create table if not exists tt_team_xx.parent_tries(
  uid uuid not null,
  at  timestamptz not null default now()
);
create index if not exists parent_tries_uid on tt_team_xx.parent_tries(uid, at);
alter table tt_team_xx.parent_tries enable row level security;
revoke all on tt_team_xx.parent_tries from anon, authenticated;

create or replace function tt_team_xx.parents_required() returns boolean
language sql stable security definer set search_path = tt_team_xx as $$
  select coalesce((select required from tt_team_xx.parent_settings where id = 1), false);
$$;

-- the current players this phone is linked to, by name
create or replace function tt_team_xx.my_children() returns setof text
language sql stable security definer set search_path = tt_team_xx as $$
  select p.name from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
  where l.uid = auth.uid() and p.current order by p.num nulls last, p.name;
$$;

create or replace function tt_team_xx.is_parent_of(p_player text) returns boolean
language sql stable security definer set search_path = tt_team_xx as $$
  select exists (select 1 from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
                 where l.uid = auth.uid() and p.name = p_player and p.current);
$$;

-- one vote per family: the phone's first linked child stands for the family
create or replace function tt_team_xx.family_key() returns text
language sql stable security definer set search_path = tt_team_xx as $$
  select 'family:' || min(l.player_id) from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
  where l.uid = auth.uid() and p.current;
$$;

-- a parent types a code: link this phone to that child and return the child's name (null for a wrong code;
-- it doesn't raise an error, so the wrong try is still counted)
create or replace function tt_team_xx.link_family(p_code text) returns text
language plpgsql security definer set search_path = tt_team_xx as $$
declare c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); pid text; pname text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from tt_team_xx.parent_tries where at < now() - interval '1 hour';
  if (select count(*) from tt_team_xx.parent_tries where uid = auth.uid()) >= 5 then
    raise exception 'Too many tries. Wait an hour, or ask the coach to check the code.';
  end if;
  select f.player_id, p.name into pid, pname from tt_team_xx.family_codes f join tt_team_xx.players p on p.id = f.player_id
  where f.code = c and p.current;
  if pid is null then
    insert into tt_team_xx.parent_tries(uid) values (auth.uid());
    return null;
  end if;
  insert into tt_team_xx.parent_links(uid, player_id) values (auth.uid(), pid) on conflict do nothing;
  return pname;
end $$;

-- a parent removes a child from this phone (or all of them, when p_player is null)
create or replace function tt_team_xx.unlink_family(p_player text) returns void
language sql security definer set search_path = tt_team_xx as $$
  delete from tt_team_xx.parent_links l using tt_team_xx.players p
  where l.uid = auth.uid() and p.id = l.player_id and (p_player is null or p.name = p_player);
$$;

-- this phone's own availability answers, so a parent sees what they said
create or replace function tt_team_xx.my_availability() returns table(match_id text, player text, status text)
language sql stable security definer set search_path = tt_team_xx as $$
  select a.match_id, a.player, a.status from tt_team_xx.availability a where tt_team_xx.is_parent_of(a.player);
$$;

-- ---------- Coaches: see and reset codes ----------
create or replace function tt_team_xx.new_family_code(p_player text) returns text
language plpgsql security definer set search_path = tt_team_xx as $$
declare abc text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; c text; i int;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can make family codes'; end if;
  if not exists (select 1 from tt_team_xx.players where id = p_player) then raise exception 'unknown player'; end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    exit when not exists (select 1 from tt_team_xx.family_codes where code = c);
  end loop;
  delete from tt_team_xx.parent_links where player_id = p_player;   -- phones using the old code lose access
  insert into tt_team_xx.family_codes(player_id, code, created) values (p_player, c, now())
  on conflict (player_id) do update set code = excluded.code, created = excluded.created;
  return c;
end $$;

-- every current player with their code (made now if they haven't got one) and how many phones are linked
create or replace function tt_team_xx.family_overview() returns table(player_id text, player text, num int, code text, phones bigint)
language plpgsql security definer set search_path = tt_team_xx as $$
declare r record;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can see family codes'; end if;
  for r in select p.id from tt_team_xx.players p where p.current and not exists (select 1 from tt_team_xx.family_codes f where f.player_id = p.id) loop
    perform tt_team_xx.new_family_code(r.id);
  end loop;
  return query
    select p.id, p.name, p.num, f.code, (select count(*) from tt_team_xx.parent_links l where l.player_id = p.id)
    from tt_team_xx.players p join tt_team_xx.family_codes f on f.player_id = p.id
    where p.current order by p.num nulls last, p.name;
end $$;

-- ---------- Availability: parents answer for their own children ----------
create or replace function tt_team_xx.set_availability(p_match text, p_player text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if not (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(p_player) or not tt_team_xx.parents_required()) then
    raise exception 'Sign in with your family code first';
  end if;
  if not exists (select 1 from matches where id = p_match and date >= current_date - 1) then raise exception 'unknown fixture'; end if;
  if not exists (select 1 from players where name = p_player and current) then raise exception 'unknown player'; end if;
  insert into availability(match_id, player, status, updated) values (p_match, p_player, p_status, now())
  on conflict (match_id, player) do update set status = excluded.status, updated = now();
end $$;

-- ---------- Votes: one per family once signed in ----------
create or replace function tt_team_xx.cast_vote(p_poll text, p_voter text, p_choice int)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare p tt_team_xx.polls; v text := tt_team_xx.family_key();
begin
  select * into p from tt_team_xx.polls where id = p_poll;
  if p.id is null or p.closed or (p.closes is not null and p.closes < now()) then raise exception 'This vote has closed'; end if;
  if p_choice < 0 or p_choice >= jsonb_array_length(p.options) then raise exception 'bad choice'; end if;
  if v is null then
    if tt_team_xx.parents_required() then raise exception 'Sign in with your family code to vote'; end if;
    v := p_voter;
    if length(v) < 16 or length(v) > 64 then raise exception 'bad voter'; end if;
  end if;
  insert into tt_team_xx.poll_votes(poll_id, voter, choice) values (p_poll, v, p_choice)
  on conflict (poll_id, voter) do update set choice = excluded.choice, updated = now();
end $$;

-- the family's own votes, so every linked phone shows what the family chose
create or replace function tt_team_xx.my_votes() returns table(poll_id text, choice int)
language sql stable security definer set search_path = tt_team_xx as $$
  select v.poll_id, v.choice from tt_team_xx.poll_votes v where v.voter = tt_team_xx.family_key();
$$;

revoke execute on function tt_team_xx.parents_required(), tt_team_xx.my_children(), tt_team_xx.is_parent_of(text), tt_team_xx.family_key(),
  tt_team_xx.link_family(text), tt_team_xx.unlink_family(text), tt_team_xx.my_availability(), tt_team_xx.new_family_code(text),
  tt_team_xx.family_overview(), tt_team_xx.my_votes() from public, anon;
grant execute on function tt_team_xx.my_children(), tt_team_xx.is_parent_of(text), tt_team_xx.link_family(text), tt_team_xx.unlink_family(text),
  tt_team_xx.my_availability(), tt_team_xx.new_family_code(text), tt_team_xx.family_overview(), tt_team_xx.my_votes() to authenticated;
grant execute on function tt_team_xx.parents_required() to anon, authenticated;
grant execute on function tt_team_xx.set_availability(text,text,text), tt_team_xx.cast_vote(text,text,int) to anon, authenticated;

-- ===================== 11_rugby.sql =====================
-- Added 2026-10-22: rugby union and rugby league (TEAM.sport in team.js, or the sport on the Team setup page). Safe to re-run.
-- A rugby team keeps each player's tries in matches.played (where football keeps goals) and the score in points.
-- Each player's kicks go here: {"Mia": {"con": 2, "pen": 1, "drop": 0}} (conversions, penalty goals, drop goals).
-- Football teams can run this too: the column just stays empty.
alter table tt_team_xx.matches add column if not exists kicks jsonb not null default '{}'::jsonb;

-- ===================== 12_preview_alert.sql =====================
-- Added 2026-10-23: "Match preview" alert, sent once per game the first time a coach saves a preview.
-- Safe to re-run. Run it once on every team's database (SQL editor), then redeploy the notify edge function.
-- Goes to phones with Reminders on (the same ones that get the squad and kick-off alerts).
alter table tt_team_xx.push_log add column if not exists preview_sent boolean not null default false;
create or replace function tt_team_xx.push_claim_preview(p_match text)
returns boolean language plpgsql security definer set search_path = tt_team_xx as $$
begin
  insert into tt_team_xx.push_log (match_id) values (p_match) on conflict do nothing;
  update tt_team_xx.push_log set preview_sent = true where match_id = p_match and not preview_sent;
  return found;
end $$;
revoke all on function tt_team_xx.push_claim_preview(text) from public, anon, authenticated;

-- ===================== 13_cheers.sql =====================
-- Added 2026-10-24: supporter cheers. Safe to re-run. Run it once on every team's database (SQL editor).
-- Anyone with the site link can send a ready-made cheer to the team in the week before a game and during it, with
-- their own first name if they like. The words are picked from a list in the site (no typing), and cheers go to the
-- whole team, never to a named child. Limits: 3 cheers per phone every 10 minutes, 30 a minute and 200 a game in all.
-- A coach can hide any cheer, or turn cheers off for the team. Cheers are deleted 30 days after they're sent.

-- ---------- Team switch: a coach can turn cheers off ----------
create table if not exists tt_team_xx.cheer_settings(
  id    int primary key default 1 check (id = 1),
  muted boolean not null default false   -- true: nobody can send cheers and none are shown
);
insert into tt_team_xx.cheer_settings (id) values (1) on conflict do nothing;
alter table tt_team_xx.cheer_settings enable row level security;
drop policy if exists "everyone reads cheer settings" on tt_team_xx.cheer_settings;
create policy "everyone reads cheer settings" on tt_team_xx.cheer_settings for select using (true);
drop policy if exists "coaches change cheer settings" on tt_team_xx.cheer_settings;
create policy "coaches change cheer settings" on tt_team_xx.cheer_settings for update to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.cheer_settings to anon, authenticated;
grant update on tt_team_xx.cheer_settings to authenticated;

-- ---------- The cheers ----------
create table if not exists tt_team_xx.cheers(
  id       bigint generated always as identity primary key,
  match_id text not null references tt_team_xx.matches(id) on delete cascade,
  cheer    smallint not null,   -- which ready-made cheer (its place in the site's list)
  name     text,                -- the sender's own first name, if they gave one
  voter    text not null,       -- a random code made on the sender's phone, only for the limits
  at       timestamptz not null default now(),
  hidden   boolean not null default false
);
create index if not exists cheers_match on tt_team_xx.cheers(match_id, id);
create index if not exists cheers_voter on tt_team_xx.cheers(voter, at);
alter table tt_team_xx.cheers enable row level security;   -- no policies: everything goes through the functions below
revoke all on tt_team_xx.cheers from anon, authenticated;

create or replace function tt_team_xx.send_cheer(p_match text, p_voter text, p_cheer int, p_name text)
returns bigint language plpgsql security definer set search_path = tt_team_xx as $$
declare d date; today date := (now() at time zone 'Europe/London')::date;
        n text := left(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[^A-Za-zÀ-ÖØ-öø-ÿ'' -]', '', 'g'), '\s+', ' ', 'g')), 20);
        new_id bigint;
begin
  if (select muted from tt_team_xx.cheer_settings where id = 1) then raise exception 'Cheers are off for this team'; end if;
  if n = '' then raise exception 'Add your first name'; end if;
  if p_cheer is null or p_cheer < 0 or p_cheer > 49 then raise exception 'Pick a cheer'; end if;
  if p_voter is null or length(p_voter) not between 8 and 64 then raise exception 'This phone can''t send cheers'; end if;
  select date into d from tt_team_xx.matches where id = p_match;
  if d is null or d < today or d > today + 7 then raise exception 'Cheers open a week before the game'; end if;
  delete from tt_team_xx.cheers where at < now() - interval '30 days';
  if (select count(*) from tt_team_xx.cheers where voter = p_voter and at > now() - interval '10 minutes') >= 3 then
    raise exception 'Slow down: 3 cheers every 10 minutes';
  end if;
  if (select count(*) from tt_team_xx.cheers where match_id = p_match and at > now() - interval '1 minute') >= 30
     or (select count(*) from tt_team_xx.cheers where match_id = p_match) >= 200 then
    raise exception 'Lots of cheers already. Try again later';
  end if;
  insert into tt_team_xx.cheers(match_id, cheer, name, voter) values (p_match, p_cheer, nullif(n, ''), p_voter) returning id into new_id;
  return new_id;
end $$;

-- the latest 50 cheers for a game (never the phone codes)
create or replace function tt_team_xx.cheers_for(p_match text) returns table(id bigint, cheer smallint, name text, at timestamptz)
language sql stable security definer set search_path = tt_team_xx as $$
  select * from (select c.id, c.cheer, c.name, c.at from tt_team_xx.cheers c
                 where c.match_id = p_match and not c.hidden and not coalesce((select muted from tt_team_xx.cheer_settings where id = 1), false)
                 order by c.id desc limit 50) x order by id;
$$;

create or replace function tt_team_xx.hide_cheer(p_id bigint) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if not tt_team_xx.is_coach() then raise exception 'Coaches only'; end if;
  update tt_team_xx.cheers set hidden = true where id = p_id;
end $$;

revoke all on function tt_team_xx.send_cheer(text,text,int,text), tt_team_xx.cheers_for(text), tt_team_xx.hide_cheer(bigint) from public;
grant execute on function tt_team_xx.send_cheer(text,text,int,text), tt_team_xx.cheers_for(text) to anon, authenticated;
grant execute on function tt_team_xx.hide_cheer(bigint) to authenticated;

-- ===================== 14_tournament_teams.sql =====================
-- Added 2026-10-26: the teams entered in a tournament, and which group each is in. Safe to re-run.
-- A list like [{"name":"Beamish","group":"A"}, ...]. group is "" until the groups are drawn, and the site then shows
-- "Groups to be drawn". Coaches change it on the Edit tournament form; everyone can read it (it's on the public page).
alter table tt_team_xx.tournaments add column if not exists teams jsonb not null default '[]'::jsonb;
alter table tt_team_xx.tournaments drop constraint if exists tournaments_teams_is_list;
alter table tt_team_xx.tournaments add constraint tournaments_teams_is_list check (jsonb_typeof(teams) = 'array' and jsonb_array_length(teams) <= 64);
notify pgrst, 'reload schema';

-- ===================== 15_tournament_squad.sql =====================
-- Added 2026-10-31: the squad picked for a tournament, before its games are on the site. Safe to re-run.
-- A list of first names, like matches.squad. Coaches pick it from the tournament card (Pick squad), parents see it on
-- the tournament card, and every game added to the tournament starts with it. Everyone can read it (it's on the public page).
alter table tt_team_xx.tournaments add column if not exists squad jsonb;
alter table tt_team_xx.tournaments drop constraint if exists tournaments_squad_is_list;
alter table tt_team_xx.tournaments add constraint tournaments_squad_is_list check (squad is null or (jsonb_typeof(squad) = 'array' and jsonb_array_length(squad) <= 60));
notify pgrst, 'reload schema';

-- ===================== 16_availability_alerts.sql =====================
-- Added 2026-10-31: availability alerts, training availability and reminders to answer. Safe to re-run.
-- 1. A coach can have an alert on their phone each time a parent says whether their child can make a game or training.
-- 2. Parents answer for training as well as games (training_availability; only coaches see the answers).
-- 3. Reminders to answer go the Wednesday evening before a game and 24 hours before training. A phone signed in
--    with a family code gets one while its own child hasn't answered; phones that aren't signed in and coaches'
--    phones don't get them.
-- Run it on every team's database (and for every team schema), then redeploy the notify edge function.

-- ---------- Which sign-in turned alerts on ----------
-- uid: the phone's sign-in when alerts were turned on or changed (a parent's family-code sign-in, or a coach).
-- It's how a reminder knows which child the phone is for. Nothing else about the parent is stored.
alter table tt_team_xx.push_subs add column if not exists uid uuid references auth.users(id) on delete set null;
alter table tt_team_xx.push_subs add column if not exists coach boolean not null default false;   -- a coach's phone
alter table tt_team_xx.push_subs add column if not exists avail boolean not null default false;   -- a coach wants availability answers

drop function if exists tt_team_xx.push_subscribe2(text, text, text, boolean, boolean, boolean, boolean);
create or replace function tt_team_xx.push_subscribe2(p_endpoint text, p_p256dh text, p_auth text, p_reminders boolean, p_live boolean,
                                                  p_goals boolean, p_results boolean, p_avail boolean default null)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare c boolean := tt_team_xx.is_coach();
begin
  perform tt_team_xx.push_subscribe(p_endpoint, p_p256dh, p_auth, p_reminders, p_live);  -- checks it's a real push address
  update tt_team_xx.push_subs set goals = coalesce(p_goals, false), results = coalesce(p_results, false),
    uid = auth.uid(), coach = c,
    avail = c and (case when p_avail is null then avail else p_avail end)   -- null: an older page that doesn't know about it
  where endpoint = p_endpoint;
end $$;
revoke all on function tt_team_xx.push_subscribe2(text, text, text, boolean, boolean, boolean, boolean, boolean) from public;
grant execute on function tt_team_xx.push_subscribe2(text, text, text, boolean, boolean, boolean, boolean, boolean) to anon, authenticated;

-- ---------- Training availability ----------
create table if not exists tt_team_xx.training_availability(
  day     date not null,
  player  text not null,
  status  text not null check (status in ('yes','no','maybe')),
  updated timestamptz not null default now(),
  primary key(day, player)
);
alter table tt_team_xx.training_availability enable row level security;
drop policy if exists "coaches read training availability" on tt_team_xx.training_availability;
create policy "coaches read training availability" on tt_team_xx.training_availability for select using (tt_team_xx.is_coach());
drop policy if exists "coaches write training availability" on tt_team_xx.training_availability;
create policy "coaches write training availability" on tt_team_xx.training_availability for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
-- anon can "read" it (and gets no rows): that's how the site knows the feature is switched on
grant select on tt_team_xx.training_availability to anon, authenticated;
grant insert, update, delete on tt_team_xx.training_availability to authenticated;
revoke insert, update, delete, truncate on tt_team_xx.training_availability from anon;

-- a parent answers for their own child (or anyone, while "parents must sign in" is off), for a real upcoming session
create or replace function tt_team_xx.set_training_availability(p_day date, p_player text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare t tt_team_xx.training;
begin
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if not (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(p_player) or not tt_team_xx.parents_required()) then
    raise exception 'Sign in with your family code first';
  end if;
  select * into t from tt_team_xx.training where id = 1;
  if t.id is null or p_day < current_date - 1 or p_day > current_date + 60 or trim(to_char(p_day, 'Day')) <> t.day
     or p_day = any(t.off) or (t.until is not null and p_day > t.until) then
    raise exception 'unknown training session';
  end if;
  if not exists (select 1 from tt_team_xx.players where name = p_player and current) then raise exception 'unknown player'; end if;
  insert into tt_team_xx.training_availability(day, player, status, updated) values (p_day, p_player, p_status, now())
  on conflict (day, player) do update set status = excluded.status, updated = now();
end $$;
grant execute on function tt_team_xx.set_training_availability(date, text, text) to anon, authenticated;

-- this phone's own training answers
create or replace function tt_team_xx.my_training_availability() returns table(day date, player text, status text)
language sql stable security definer set search_path = tt_team_xx as $$
  select a.day, a.player, a.status from tt_team_xx.training_availability a where a.day >= current_date - 1 and tt_team_xx.is_parent_of(a.player);
$$;
revoke execute on function tt_team_xx.my_training_availability() from public, anon;
grant execute on function tt_team_xx.my_training_availability() to authenticated;

-- ---------- Used by the notify edge function only ----------
-- Once-only and changed-since-sent markers, keyed by text in push_log:
--   "av:<match>|<player>" and "tav:<day>|<player>": the answer last sent to coaches
--   "avr:<match>" and "trr:<day>": the reminder to answer has gone
alter table tt_team_xx.push_log add column if not exists note_sent text;
create or replace function tt_team_xx.push_claim_note(p_key text, p_value text)
returns boolean language plpgsql security definer set search_path = tt_team_xx as $$
begin
  insert into tt_team_xx.push_log (match_id) values (p_key) on conflict do nothing;
  update tt_team_xx.push_log set note_sent = p_value where match_id = p_key and note_sent is distinct from p_value;
  return found;
end $$;
revoke all on function tt_team_xx.push_claim_note(text, text) from public, anon, authenticated;

-- phones of current coaches who asked for availability answers
create or replace function tt_team_xx.avail_coach_targets()
returns table(endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = tt_team_xx as $$
  select s.endpoint, s.p256dh, s.auth from tt_team_xx.push_subs s
  join auth.users u on u.id = s.uid
  where s.avail and exists (select 1 from tt_team_xx.coaches c where c.email = lower(u.email));
$$;
revoke all on function tt_team_xx.avail_coach_targets() from public, anon, authenticated;

-- who to remind about a game (p_match) or a training session (p_day), and which of their children haven't answered.
-- Phones with Reminders on, not coaches, signed in with a family code, and only while one of their own children is
-- still to answer. Phones not signed in never get one: they could be anyone's (grandparents, fans).
create or replace function tt_team_xx.avail_reminder_targets(p_match text, p_day date)
returns table(endpoint text, p256dh text, auth text, kids text[])
language sql stable security definer set search_path = tt_team_xx as $$
  with waiting as (
    select p.id, p.name, p.num from tt_team_xx.players p
    where p.current
      and not (p_match is not null and exists (select 1 from tt_team_xx.availability a where a.match_id = p_match and a.player = p.name))
      and not (p_day is not null and exists (select 1 from tt_team_xx.training_availability t where t.day = p_day and t.player = p.name))
  )
  select s.endpoint, s.p256dh, s.auth, x.kids
  from tt_team_xx.push_subs s
  cross join lateral (
    select count(*) as linked,
           coalesce(array_agg(w.name order by w.num nulls last, w.name) filter (where w.id is not null), '{}') as kids
    from tt_team_xx.parent_links l
    join tt_team_xx.players p on p.id = l.player_id and p.current
    left join waiting w on w.id = p.id
    where s.uid is not null and l.uid = s.uid
  ) x
  where s.reminders and not s.coach
    and x.linked > 0 and cardinality(x.kids) > 0;   -- only phones signed in with a family code (Sean, 31 Oct)
$$;
revoke all on function tt_team_xx.avail_reminder_targets(text, date) from public, anon, authenticated;

-- The team's name and alert settings for the notify function, for a team that shares this project in its own schema
-- (the project's own team uses the notify function's secrets). Same shape as TEAM in team.js:
-- {"name": "...", "ageGroup": "...", "publicScores": false, "sport": "football", "potm": {"sponsor": "", "icon": "🏆"}}
create table if not exists tt_team_xx.alert_team(
  id       int primary key default 1 check (id = 1),
  settings jsonb not null default '{}'::jsonb
);
alter table tt_team_xx.alert_team enable row level security;   -- no policies: only the edge function reads it
revoke all on tt_team_xx.alert_team from anon, authenticated;


-- ===================== 17_sponsors.sql =====================
-- Added 2026-10-31: team sponsors. Safe to re-run. Run it once on every team's database (SQL editor).
-- Coaches add, change and remove the team's sponsors on the Sponsors page (name, logo, an optional link and an
-- optional line on what they sponsor). Everyone sees them in the "Thank you to our sponsors" strip on the home page.
-- Logos are small pictures shrunk on the coach's phone and kept here as text, like opposition badges.
-- Nothing about children goes in this table.
create table if not exists tt_team_xx.sponsors(
  id      bigint generated always as identity primary key,
  name    text not null check (length(btrim(name)) between 1 and 80),
  logo    text check (logo is null or length(logo) <= 400000),
  url     text check (url is null or (url ~* '^https?://' and length(url) <= 300)),
  about   text check (about is null or length(about) <= 60),   -- e.g. "Home kit" or "Player of the match"
  sort    int not null default 0,
  created timestamptz not null default now()
);
alter table tt_team_xx.sponsors enable row level security;
drop policy if exists "everyone reads sponsors" on tt_team_xx.sponsors;
create policy "everyone reads sponsors" on tt_team_xx.sponsors for select using (true);
drop policy if exists "coaches write sponsors" on tt_team_xx.sponsors;
create policy "coaches write sponsors" on tt_team_xx.sponsors for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.sponsors to anon, authenticated;
grant insert, update, delete on tt_team_xx.sponsors to authenticated;

-- ===================== 18_player_ratings.sql =====================
-- Added 2026-11-01: coach ratings. Safe to re-run. Run it once on every team's database (SQL editor).
-- After each game the coaches give every player who played a score out of 10. The Player ratings page adds them up
-- over the season (totals and averages) to help pick the coaches' player of the year.
-- COACHES ONLY: nobody else can read a single row. Visitors (anon) have no rights on the table at all, and parents
-- signed in with a family code are "authenticated" but is_coach() is false for them, so the rules refuse them too.
create table if not exists tt_team_xx.player_ratings(
  match_id text not null references tt_team_xx.matches(id) on delete cascade,
  player   text not null check (length(btrim(player)) between 1 and 60),   -- first name, as in matches.played
  score    smallint not null check (score between 1 and 10),
  updated  timestamptz not null default now(),
  primary key (match_id, player)
);
alter table tt_team_xx.player_ratings enable row level security;
drop policy if exists "coaches only read ratings" on tt_team_xx.player_ratings;
create policy "coaches only read ratings" on tt_team_xx.player_ratings for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches only write ratings" on tt_team_xx.player_ratings;
create policy "coaches only write ratings" on tt_team_xx.player_ratings for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.player_ratings from anon, public;
grant select, insert, update, delete on tt_team_xx.player_ratings to authenticated;

-- ===================== 19_player_birthdays.sql =====================
-- Added 2026-11-01: player birthdays. Safe to re-run. Run it once on every team's database (SQL editor).
-- Coaches can note each player's birthday so the site reminds them when one is coming up.
-- DAY AND MONTH ONLY, never the year: no date of birth and no age is stored anywhere.
-- COACHES ONLY: nobody else can read a single row. Visitors (anon) have no rights on the table at all, and parents
-- signed in with a family code are "authenticated" but is_coach() is false for them, so the rules refuse them too.
create table if not exists tt_team_xx.player_birthdays(
  player  text primary key check (length(btrim(player)) between 1 and 60),   -- first name, as in players.name
  bday    text not null check (bday ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),   -- "MM-DD", e.g. "03-14"
  updated timestamptz not null default now()
);
alter table tt_team_xx.player_birthdays enable row level security;
drop policy if exists "coaches only read birthdays" on tt_team_xx.player_birthdays;
create policy "coaches only read birthdays" on tt_team_xx.player_birthdays for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches only write birthdays" on tt_team_xx.player_birthdays;
create policy "coaches only write birthdays" on tt_team_xx.player_birthdays for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.player_birthdays from anon, public;
grant select, insert, update, delete on tt_team_xx.player_birthdays to authenticated;

-- ===================== 20_player_of_month.sql =====================
-- Added 2026-11-01: player of the month. Safe to re-run. Run it once on every team's database (SQL editor).
-- Coaches pick one player each month on the Player of the month page, with an optional line on why. Everyone sees it
-- on the home page, the honours board and the player's own page, and coaches make a poster for Facebook or WhatsApp.
-- First names only, like everything else on the site.
create table if not exists tt_team_xx.player_of_month(
  month   text primary key check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),   -- e.g. '2026-10' for October 2026
  player  text not null check (length(btrim(player)) between 1 and 60),
  note    text check (note is null or length(note) <= 160),               -- e.g. "Brilliant in goal all month"
  updated timestamptz not null default now()
);
alter table tt_team_xx.player_of_month enable row level security;
drop policy if exists "everyone reads player of the month" on tt_team_xx.player_of_month;
create policy "everyone reads player of the month" on tt_team_xx.player_of_month for select using (true);
drop policy if exists "coaches write player of the month" on tt_team_xx.player_of_month;
create policy "coaches write player of the month" on tt_team_xx.player_of_month for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.player_of_month to anon, authenticated;
grant insert, update, delete on tt_team_xx.player_of_month to authenticated;

-- ===================== 21_kit_sizes.sql =====================
-- Added 2026-11-01: kit sizes. Safe to re-run. Run it once on every team's database (SQL editor).
-- Coaches, or each family for their own child, note the player's shirt, shorts and socks size (and anything else, e.g. gloves) so ordering kit is easy.
-- The Kit sizes page adds them up into an order list they can copy for the kit supplier.
-- WHO CAN SEE IT: the team's signed-in coaches see and change everyone's sizes. A parent signed in with a family code
-- sees and changes only their own child's sizes (is_parent_of). Visitors (anon) have no rights on the table at all.
create table if not exists tt_team_xx.player_kit(
  player  text primary key check (length(btrim(player)) between 1 and 60),   -- first name, as in players.name
  shirt   text check (length(shirt) <= 20),
  shorts  text check (length(shorts) <= 20),
  socks   text check (length(socks) <= 20),
  notes   text check (length(notes) <= 120),
  updated timestamptz not null default now()
);
alter table tt_team_xx.player_kit enable row level security;
drop policy if exists "coaches only read kit sizes" on tt_team_xx.player_kit;
drop policy if exists "coaches only write kit sizes" on tt_team_xx.player_kit;
drop policy if exists "coaches and own family read kit sizes" on tt_team_xx.player_kit;
create policy "coaches and own family read kit sizes" on tt_team_xx.player_kit for select to authenticated
  using (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(player));
drop policy if exists "coaches and own family write kit sizes" on tt_team_xx.player_kit;
create policy "coaches and own family write kit sizes" on tt_team_xx.player_kit for all to authenticated
  using (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(player)) with check (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(player));
revoke all on tt_team_xx.player_kit from anon, public;
grant select, insert, update, delete on tt_team_xx.player_kit to authenticated;

-- ===================== 22_coach_availability.sql =====================
-- Added 2026-11-01: coaches answer availability for any player. Safe to re-run. Run it on every team's database
-- (and for every team schema, tools/team_schema_sql.py --only 22_coach_availability.sql).
-- A parent often tells the coach on WhatsApp or at training instead of using the site. A signed-in coach can now set
-- (or change, or clear) any current player's answer for a game or training, and it counts exactly like the parent's:
-- Pick squad, the "not answered yet" list and the reminders all use it, and a parent signed in with the family code
-- sees the answer on their own phone.
-- by_coach marks an answer a coach set, so the coaches can see who said it. A parent answering again clears the mark.

alter table tt_team_xx.availability add column if not exists by_coach boolean not null default false;
alter table tt_team_xx.training_availability add column if not exists by_coach boolean not null default false;

create or replace function tt_team_xx.set_availability(p_match text, p_player text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare c boolean := tt_team_xx.is_coach();
begin
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if not (c or tt_team_xx.is_parent_of(p_player) or not tt_team_xx.parents_required()) then
    raise exception 'Sign in with your family code first';
  end if;
  if not exists (select 1 from matches where id = p_match and date >= current_date - 1) then raise exception 'unknown fixture'; end if;
  if not exists (select 1 from players where name = p_player and current) then raise exception 'unknown player'; end if;
  insert into availability(match_id, player, status, updated, by_coach) values (p_match, p_player, p_status, now(), c)
  on conflict (match_id, player) do update set status = excluded.status, updated = now(), by_coach = excluded.by_coach;
end $$;
grant execute on function tt_team_xx.set_availability(text,text,text) to anon, authenticated;

create or replace function tt_team_xx.set_training_availability(p_day date, p_player text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare t tt_team_xx.training; c boolean := tt_team_xx.is_coach();
begin
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if not (c or tt_team_xx.is_parent_of(p_player) or not tt_team_xx.parents_required()) then
    raise exception 'Sign in with your family code first';
  end if;
  select * into t from tt_team_xx.training where id = 1;
  if t.id is null or p_day < current_date - 1 or p_day > current_date + 60 or trim(to_char(p_day, 'Day')) <> t.day
     or p_day = any(t.off) or (t.until is not null and p_day > t.until) then
    raise exception 'unknown training session';
  end if;
  if not exists (select 1 from tt_team_xx.players where name = p_player and current) then raise exception 'unknown player'; end if;
  insert into tt_team_xx.training_availability(day, player, status, updated, by_coach) values (p_day, p_player, p_status, now(), c)
  on conflict (day, player) do update set status = excluded.status, updated = now(), by_coach = excluded.by_coach;
end $$;
grant execute on function tt_team_xx.set_training_availability(date, text, text) to anon, authenticated;

-- ===================== 23_tournament_report.sql =====================
-- Added 2026-11-01: one report for a whole tournament, instead of a report for each of its games. Safe to re-run.
-- Coaches write it from the tournament card (Write tournament report); everyone can read it (it's on the public page,
-- at ?tour=<id>), like matches.report.
alter table tt_team_xx.tournaments add column if not exists report text;
alter table tt_team_xx.tournaments drop constraint if exists tournaments_report_length;
alter table tt_team_xx.tournaments add constraint tournaments_report_length check (report is null or length(report) <= 20000);
notify pgrst, 'reload schema';

-- ===================== 24_shared_coaches.sql =====================
-- Added 2026-11: sister teams whose coaches run both sites share one coach list.
-- Team setup step 5 already writes tt_team_xx.coaches, which is the list sign-in checks (the sign-up check and
-- is_coach), so a coach added there can sign in straight away. This adds tt_team_xx.coach_share: the schemas of other
-- teams in this project that use the same coaches (e.g. Newton Aycliffe U11s Wildcats and Pumas). Adding or removing
-- a coach on one site then does the same on the others. Only the database owner fills coach_share in; the site
-- can't read or change it. Safe to re-run.
create table if not exists tt_team_xx.coach_share (schema_name text primary key);
alter table tt_team_xx.coach_share enable row level security;   -- no policies: hidden from the site
revoke all on tt_team_xx.coach_share from anon, authenticated;

create or replace function tt_team_xx.add_coach(new_email text) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(trim(coalesce(new_email, ''))); s text;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can add coaches'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That doesn''t look like an email address'; end if;
  insert into tt_team_xx.coaches (email) values (em) on conflict do nothing;
  for s in select schema_name from tt_team_xx.coach_share loop
    if to_regclass(format('%I.coaches', s)) is not null then
      execute format('insert into %I.coaches (email) values ($1) on conflict do nothing', s) using em;
    end if;
  end loop;
end $$;

create or replace function tt_team_xx.remove_coach(old_email text) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(trim(coalesce(old_email, ''))); s text;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can remove coaches'; end if;
  if em = lower(auth.jwt() ->> 'email') then raise exception 'You can''t remove yourself'; end if;
  delete from tt_team_xx.coaches where email = em;
  for s in select schema_name from tt_team_xx.coach_share loop
    if to_regclass(format('%I.coaches', s)) is not null then
      execute format('delete from %I.coaches where email = $1', s) using em;
    end if;
  end loop;
end $$;

-- which sites a coach added here also goes on (Team setup shows it), as site names are not stored: just a count
create or replace function tt_team_xx.coach_share_count() returns int
language sql stable security definer set search_path = tt_team_xx as $$
  select case when tt_team_xx.is_coach() then (select count(*)::int from tt_team_xx.coach_share) else 0 end;
$$;
revoke execute on function tt_team_xx.add_coach(text), tt_team_xx.remove_coach(text), tt_team_xx.coach_share_count() from public, anon;
grant execute on function tt_team_xx.add_coach(text), tt_team_xx.remove_coach(text), tt_team_xx.coach_share_count() to authenticated;

-- ===================== 25_active_days.sql =====================
-- Added 2026-11: how many coaches and parents use the site. One row per signed-in person per day: a coach, or a
-- parent's phone linked by a family code. Plain visitors are already counted in page_views (1_schema.sql).
-- Only the user id, the day and how many times the site was opened that day are kept, never names or emails.
-- Coaches see the totals on the home page's Website visits card (active_summary); the rows themselves are hidden.
-- Safe to re-run.
create table if not exists tt_team_xx.active_days(
  day date not null default (now() at time zone 'Europe/London')::date,
  uid uuid not null,
  role text not null check (role in ('coach', 'parent')),
  opens int not null default 1,
  primary key (day, uid));
alter table tt_team_xx.active_days enable row level security;   -- no policies: only the functions below touch it
revoke all on tt_team_xx.active_days from anon, authenticated;

-- the site calls this once per page load when someone is signed in
create or replace function tt_team_xx.log_active() returns void
language plpgsql security definer set search_path = tt_team_xx as $$
declare r text;
begin
  if auth.uid() is null then return; end if;
  if tt_team_xx.is_coach() then r := 'coach';
  elsif exists (select 1 from tt_team_xx.parent_links where uid = auth.uid()) then r := 'parent';
  else return; end if;
  insert into tt_team_xx.active_days as a (day, uid, role) values ((now() at time zone 'Europe/London')::date, auth.uid(), r)
  on conflict (day, uid) do update set opens = a.opens + 1, role = excluded.role;
end $$;

-- coaches only: people signed in per day, plus how many different coaches and parents overall and in the last 7 days
create or replace function tt_team_xx.active_summary() returns json
language sql stable security definer set search_path = tt_team_xx as $$
  select case when not tt_team_xx.is_coach() then null else json_build_object(
    'since', (select min(day) from tt_team_xx.active_days),
    'days', coalesce((select json_agg(d order by d.day) from (
        select day, count(*) filter (where role = 'coach') as coaches, count(*) filter (where role = 'parent') as parents,
               coalesce(sum(opens), 0) as opens
        from tt_team_xx.active_days group by day) d), '[]'::json),
    'coaches', (select count(distinct uid) from tt_team_xx.active_days where role = 'coach'),
    'parents', (select count(distinct uid) from tt_team_xx.active_days where role = 'parent'),
    'coaches7', (select count(distinct uid) from tt_team_xx.active_days where role = 'coach' and day > (now() at time zone 'Europe/London')::date - 7),
    'parents7', (select count(distinct uid) from tt_team_xx.active_days where role = 'parent' and day > (now() at time zone 'Europe/London')::date - 7))
  end;
$$;
revoke execute on function tt_team_xx.log_active(), tt_team_xx.active_summary() from public, anon;
grant execute on function tt_team_xx.log_active(), tt_team_xx.active_summary() to authenticated;

-- a head start from what's already known: the day each parent's phone was linked, and each coach's latest sign-in
insert into tt_team_xx.active_days (day, uid, role)
  select distinct (linked at time zone 'Europe/London')::date, uid, 'parent' from tt_team_xx.parent_links where linked is not null
  on conflict do nothing;
insert into tt_team_xx.active_days (day, uid, role)
  select (u.last_sign_in_at at time zone 'Europe/London')::date, u.id, 'coach'
  from auth.users u join tt_team_xx.coaches c on c.email = lower(u.email)
  where u.last_sign_in_at is not null and not coalesce(u.is_anonymous, false)
  on conflict do nothing;

-- ===================== 27_my_badges.sql =====================
-- Added 2026-11: badges for coaches and parents who keep coming back (the Medals page and the "Your badges" strip).
-- A signed-in coach or parent's phone reads back only its OWN days from active_days (25_active_days.sql), to count
-- days, weeks in a row and match days. Nobody can read anyone else's days; coaches still only get the totals.
-- Player medals need nothing here: the site works them out from the games. Safe to re-run.
create or replace function tt_team_xx.my_days() returns json
language sql stable security definer set search_path = tt_team_xx as $$
  select coalesce(json_agg(day order by day), '[]'::json) from tt_team_xx.active_days where uid = auth.uid() and auth.uid() is not null;
$$;
revoke execute on function tt_team_xx.my_days() from public, anon;
grant execute on function tt_team_xx.my_days() to authenticated;

-- ===================== 29_coach_photos.sql =====================
-- Added 2026-11-04: Coach photos, a private photo store for the team's coaches. Safe to re-run.
-- Run it once on every team's database (for a team in its own schema: tools/team_schema_sql.py <schema> --only 29_coach_photos.sql).
-- Coaches keep match, training and team photos here to share among themselves (for graphics, the end-of-season
-- night and so on). NOTHING here is ever shown on the site.
-- WHO CAN SEE IT: only the team's signed-in coaches (is_coach()). Visitors (anon) and parents signed in with a family
-- code have no rights on the table or the files at all. The storage bucket is PRIVATE: there are no public links, and
-- the site opens each picture with a signed link that runs out after an hour.
-- The site re-draws every photo before upload, which also strips the location data phones put in pictures.
create table if not exists tt_team_xx.coach_photos(
  id       uuid primary key default gen_random_uuid(),
  album    text not null default '' check (length(album) <= 80),   -- e.g. "v Beamish, Sat 24 Oct" or "Training"
  match_id text,                                                    -- matches.id when the album is a game (no foreign key)
  path     text not null,                                           -- full size, in the coach-photos bucket
  thumb    text not null,                                           -- small copy, in the coach-photos bucket
  caption  text not null default '' check (length(caption) <= 200),
  w int, h int,
  created  timestamptz not null default now()
);
create index if not exists coach_photos_album on tt_team_xx.coach_photos(album);
alter table tt_team_xx.coach_photos enable row level security;
drop policy if exists "coaches only coach photos" on tt_team_xx.coach_photos;
create policy "coaches only coach photos" on tt_team_xx.coach_photos for all to authenticated
  using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.coach_photos from anon, public;
grant select, insert, update, delete on tt_team_xx.coach_photos to authenticated;

-- videos (added 2026-11-21): the phone's own MP4 / MOV file, up to 50 MB, with a JPEG thumbnail made from it.
-- The site blanks out the file's metadata (where it was filmed) before upload. Photos have kind 'photo'.
alter table tt_team_xx.coach_photos add column if not exists kind text not null default 'photo';
alter table tt_team_xx.coach_photos add column if not exists secs int;                -- a video's length in seconds
alter table tt_team_xx.coach_photos drop constraint if exists coach_photos_kind_check;
alter table tt_team_xx.coach_photos add constraint coach_photos_kind_check check (kind in ('photo', 'video'));

-- the files: a private bucket (public = false), JPEG photos and phone videos up to 50 MB
-- (the project's Storage > Settings > Global file size limit must be at least 50 MB too)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tt_team_xx-coach-photos', 'tt_team_xx-coach-photos', false, 52428800, array['image/jpeg', 'video/mp4', 'video/quicktime', 'video/3gpp'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/quicktime', 'video/3gpp'];
drop policy if exists "tt_team_xx coaches see coach-photos" on storage.objects;
create policy "tt_team_xx coaches see coach-photos" on storage.objects for select to authenticated
  using (bucket_id = 'tt_team_xx-coach-photos' and tt_team_xx.is_coach());
drop policy if exists "tt_team_xx coaches upload coach-photos" on storage.objects;
create policy "tt_team_xx coaches upload coach-photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'tt_team_xx-coach-photos' and tt_team_xx.is_coach());
drop policy if exists "tt_team_xx coaches delete coach-photos" on storage.objects;
create policy "tt_team_xx coaches delete coach-photos" on storage.objects for delete to authenticated
  using (bucket_id = 'tt_team_xx-coach-photos' and tt_team_xx.is_coach());

-- ===================== 30_tournament_availability.sql =====================
-- Added 2026-11-04: parents (and coaches) answer availability for a whole tournament, just like a game. Safe to re-run.
-- Run it on every team's database (and for every team schema, tools/team_schema_sql.py --only 30_tournament_availability.sql).
-- The answers go in the usual availability table with match_id "t:<tournament id>", so the coach counts, "not answered
-- yet", Chase replies, Pick squad, coach alerts and the Wednesday reminders all work the same way. Answers stay open
-- until the tournament's last day is over. Nothing else changes: the table, its RLS and my_availability() already
-- take any match_id.

create or replace function tt_team_xx.set_availability(p_match text, p_player text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare c boolean := tt_team_xx.is_coach();
begin
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if not (c or tt_team_xx.is_parent_of(p_player) or not tt_team_xx.parents_required()) then
    raise exception 'Sign in with your family code first';
  end if;
  if p_match like 't:%' then
    if not exists (select 1 from tournaments where id = substr(p_match, 3)
                   and greatest(date, end_date) >= current_date - 1) then raise exception 'unknown fixture'; end if;
  elsif not exists (select 1 from matches where id = p_match and date >= current_date - 1) then raise exception 'unknown fixture'; end if;
  if not exists (select 1 from players where name = p_player and current) then raise exception 'unknown player'; end if;
  insert into availability(match_id, player, status, updated, by_coach) values (p_match, p_player, p_status, now(), c)
  on conflict (match_id, player) do update set status = excluded.status, updated = now(), by_coach = excluded.by_coach;
end $$;
grant execute on function tt_team_xx.set_availability(text,text,text) to anon, authenticated;
notify pgrst, 'reload schema';

-- ===================== 31_fixture_change.sql =====================
-- Fixture changes: when a coach changes an upcoming game's date, kick-off or venue (by hand, or by pasting the league's
-- Full-Time fixtures into "Import league fixtures"), the notify function tells parents with alerts on.
-- push_log.fixture_sig holds "date|ko|venue" as last told, so the same change is only ever sent once.
-- Re-runnable. Run on every team (tools/team_schema_sql.py --only 31_fixture_change.sql for teams in their own schema).
alter table tt_team_xx.push_log add column if not exists fixture_sig text;

-- Returns what the game was ("date|ko|venue") when it has changed since parents were last told, otherwise null.
-- p_was is what the coach's phone saw before the change; it is only used the first time (nothing told yet).
create or replace function tt_team_xx.push_claim_fixture(p_match text, p_was text)
returns text language plpgsql security definer set search_path = tt_team_xx as $$
declare cur text; old text;
begin
  select m.date::text || '|' || coalesce(trim(m.ko), '') || '|' || coalesce(trim(m.venue), '') into cur
    from tt_team_xx.matches m where m.id = p_match;
  if cur is null then return null; end if;
  insert into tt_team_xx.push_log (match_id) values (p_match) on conflict do nothing;
  select fixture_sig into old from tt_team_xx.push_log where match_id = p_match for update;
  old := coalesce(old, p_was);
  update tt_team_xx.push_log set fixture_sig = cur where match_id = p_match;
  if old is null or old = cur then return null; end if;
  return old;
end $$;
revoke all on function tt_team_xx.push_claim_fixture(text, text) from public, anon, authenticated;

-- ===================== 32_fundraiser.sql =====================
-- Added 2026-11-04: pitch fundraiser. Safe to re-run. Run it once on every team's database (SQL editor), or for a team
-- in its own schema: python3 tools/team_schema_sql.py <schema> --only 32_fundraiser.sql
--
-- Supporters buy a square on a picture of the team's pitch and put a name (and an optional message) on it.
-- It's a donation to the club, not a raffle: there are no prizes, no draw and no odds, so no gambling licence is needed.
-- Never add a prize to this. A prize makes it a lottery, and running a lottery for a club needs a Gambling Commission licence.
--
-- Money never comes through Touchline Tales. Each club links its own Stripe account (Stripe Connect, the club's account
-- pays Stripe's card fee) and supporters pay the club directly. Our fee (5%, nothing for Newton Aycliffe teams) is taken
-- by Stripe on each payment. All of that lives in the "fundraiser" edge function; this file only holds the pitch.
--
--   fundraisers    what the money is for, the goal, square prices, pitch size. Coaches set these up.
--   fund_squares   one row per square bought (or held for 35 minutes while someone pays). Only the edge function adds
--                  rows. Coaches see everything, including the supporter's email for a thank-you, and approve messages.
--   fund_board     what everyone sees: which squares are taken, the name on each (or "Anonymous"), and the message once
--                  a coach has approved it. Never the email or the amount.
--   fund_account   the club's Stripe account id. Only the edge function reads or writes it.
-- Nothing about children goes in these tables. The page asks supporters not to put children's surnames on squares.

create table if not exists tt_team_xx.fundraisers(
  id      bigint generated always as identity primary key,
  title   text not null check (length(btrim(title)) between 1 and 80),         -- what it's for, e.g. "New 9v9 goals"
  about   text check (about is null or length(about) <= 400),
  goal    int  not null check (goal between 10 and 1000000),                   -- pounds
  price   int  not null check (price between 100 and 100000),                  -- pence per square
  gold    int  check (gold is null or gold between 100 and 500000),            -- pence for a gold square, null = none
  cols    int  not null default 20 check (cols between 5 and 50),
  rows    int  not null default 10 check (rows between 5 and 40),
  ends    date,
  status  text not null default 'draft' check (status in ('draft', 'live', 'closed')),
  created timestamptz not null default now()
);
alter table tt_team_xx.fundraisers enable row level security;
drop policy if exists "everyone reads live fundraisers" on tt_team_xx.fundraisers;
create policy "everyone reads live fundraisers" on tt_team_xx.fundraisers for select using (status <> 'draft' or tt_team_xx.is_coach());
drop policy if exists "coaches write fundraisers" on tt_team_xx.fundraisers;
create policy "coaches write fundraisers" on tt_team_xx.fundraisers for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.fundraisers to anon, authenticated;
grant insert, update, delete on tt_team_xx.fundraisers to authenticated;

create table if not exists tt_team_xx.fund_squares(
  id         bigint generated always as identity primary key,
  fundraiser bigint not null references tt_team_xx.fundraisers(id) on delete cascade,
  idx        int check (idx is null or idx >= 0),          -- square number, left to right then top to bottom; null = paid but its square was lost
  state      text not null default 'held' check (state in ('held', 'paid', 'refunded')),
  name       text not null check (length(btrim(name)) between 1 and 30),
  message    text check (message is null or length(message) <= 80),
  anon       boolean not null default false,               -- show as "Anonymous"
  gold       boolean not null default false,
  amount     int,                                          -- pence the supporter paid, card fee included
  fee        int,                                          -- pence Touchline Tales kept
  email      text check (email is null or length(email) <= 200),
  approved   boolean not null default false,               -- the message shows once a coach approves it
  hidden     boolean not null default false,               -- a coach hid the name and message
  session    text,                                         -- Stripe checkout session
  payment    text,                                         -- Stripe payment intent, for refunds
  held_until timestamptz,
  created    timestamptz not null default now(),
  paid_at    timestamptz
);
create unique index if not exists fund_squares_one_per_square on tt_team_xx.fund_squares(fundraiser, idx) where state in ('held', 'paid') and idx is not null;
create index if not exists fund_squares_session on tt_team_xx.fund_squares(session);
alter table tt_team_xx.fund_squares enable row level security;
drop policy if exists "coaches read squares" on tt_team_xx.fund_squares;
create policy "coaches read squares" on tt_team_xx.fund_squares for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches moderate squares" on tt_team_xx.fund_squares;
create policy "coaches moderate squares" on tt_team_xx.fund_squares for update to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.fund_squares from anon;
grant select on tt_team_xx.fund_squares to authenticated;
-- coaches only ever change these two; everything else is the edge function's
revoke update on tt_team_xx.fund_squares from authenticated;
grant update (approved, hidden) on tt_team_xx.fund_squares to authenticated;

-- what everyone sees. A view runs as its owner, so it can read past the coaches-only rule above, but only these columns.
create or replace view tt_team_xx.fund_board as
  select s.fundraiser, s.idx, s.gold, s.state,
         case when s.state <> 'paid' then null when s.hidden then 'A supporter' when s.anon then 'Anonymous' else s.name end as name,
         case when s.state = 'paid' and s.approved and not s.hidden then s.message end as message,
         s.paid_at
    from tt_team_xx.fund_squares s
    join tt_team_xx.fundraisers f on f.id = s.fundraiser and f.status <> 'draft'
   where s.idx is not null and (s.state = 'paid' or (s.state = 'held' and s.held_until > now()));
grant select on tt_team_xx.fund_board to anon, authenticated;

-- money raised so far (pence before fees), so the progress bar doesn't need every row
create or replace function tt_team_xx.fund_total(p_fundraiser bigint) returns json
language sql stable security definer set search_path = tt_team_xx as $$
  select json_build_object('raised', coalesce(sum(case when s.gold then coalesce(f.gold, f.price) else f.price end), 0), 'squares', count(*))
    from tt_team_xx.fund_squares s join tt_team_xx.fundraisers f on f.id = s.fundraiser
   where s.fundraiser = p_fundraiser and s.state = 'paid' and f.status <> 'draft';
$$;
grant execute on function tt_team_xx.fund_total(bigint) to anon, authenticated;

create table if not exists tt_team_xx.fund_account(
  id      int primary key default 1 check (id = 1),
  stripe  text,                                   -- the club's Stripe account id (acct_...)
  ready   boolean not null default false,         -- Stripe says it can take payments
  updated timestamptz not null default now()
);
alter table tt_team_xx.fund_account enable row level security;   -- no policies: only the edge function (service role) uses it
revoke all on tt_team_xx.fund_account from anon, authenticated;

-- ===================== 33_team_photos.sql =====================
-- Added 2026-11-07: Team photos. Families and coaches share match-day photos on the Photos page. Safe to re-run.
-- Run it once on every team's database (for a team in its own schema: tools/team_schema_sql.py <schema> --only 33_team_photos.sql).
-- Needs 10_parent_login.sql (family codes) and the usual is_coach().
-- WHO CAN SEE IT: only the team's signed-in coaches, and families signed in with a family code (a phone linked to a
-- current player). Visitors (anon), and anonymous phones that never typed a right code, have no rights at all.
-- The storage bucket is PRIVATE: no public links, and the site opens each picture with a signed link that runs out after an hour.
-- SAFEGUARDS:
--   * photos go straight on for the team's families (no coach approval, Sean 7 Nov 2026)
--   * any family can ask for a photo to come down (flag_team_photo): it goes to 'waiting' straight away, so only the
--     coaches and the phone that added it can see it, until a coach puts it back or deletes it
--   * coaches can put back, caption and delete any photo; a parent can delete the ones their phone added
--   * at most 40 photos a day from one parent's phone, of which at most 10 videos
--   * no names are stored: uploader is the phone's anonymous sign-in id
-- The site re-draws every photo before upload, which also strips the location data phones put in pictures.
-- The old public "gallery" (match_photos, public bucket) is separate and stays archived.
create table if not exists tt_team_xx.team_photos(
  id       uuid primary key default gen_random_uuid(),
  match_id text not null check (length(match_id) <= 80),           -- matches.id, or 't:' || tournaments.id (no foreign key)
  path     text not null,                                           -- full size, in the team-photos bucket
  thumb    text not null,                                           -- small copy, in the team-photos bucket
  caption  text not null default '' check (length(caption) <= 200),
  w int, h int,
  status   text not null default 'waiting' check (status in ('waiting', 'approved')),
  flagged  boolean not null default false,                          -- a family asked for it to come down
  by_coach boolean not null default false,
  uploader uuid default auth.uid(),
  created  timestamptz not null default now(),
  checked  timestamptz                                              -- when a coach last put it back
);
create index if not exists team_photos_match on tt_team_xx.team_photos(match_id);
create index if not exists team_photos_uploader on tt_team_xx.team_photos(uploader, created);

-- a phone signed in with a family code for a current player
create or replace function tt_team_xx.is_family() returns boolean
language sql stable security definer set search_path = tt_team_xx as $$
  select auth.uid() is not null and exists (select 1 from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
                                            where l.uid = auth.uid() and p.current);
$$;

-- can this person open this file? (used by the storage rules below)
create or replace function tt_team_xx.can_see_team_photo(p_name text) returns boolean
language sql stable security definer set search_path = tt_team_xx as $$
  select tt_team_xx.is_coach() or (tt_team_xx.is_family() and exists (
    select 1 from tt_team_xx.team_photos f where (f.path = p_name or f.thumb = p_name)
      and (f.status = 'approved' or f.uploader = auth.uid())));
$$;

-- at most 40 a day from one parent's phone, at most 10 of them videos
create or replace function tt_team_xx.team_photos_limit() returns trigger
language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if not tt_team_xx.is_coach() and (select count(*) from tt_team_xx.team_photos
       where uploader = auth.uid() and created > now() - interval '1 day') >= 40 then
    raise exception 'That is the most photos one phone can add in a day';
  end if;
  -- videos are bigger, so at most 10 a day from one parent's phone (within the 40)
  if new.kind = 'video' and not tt_team_xx.is_coach() and (select count(*) from tt_team_xx.team_photos
       where uploader = auth.uid() and kind = 'video' and created > now() - interval '1 day') >= 10 then
    raise exception 'That is the most videos one phone can add in a day';
  end if;
  return new;
end $$;
drop trigger if exists team_photos_limit on tt_team_xx.team_photos;
create trigger team_photos_limit before insert on tt_team_xx.team_photos for each row execute function tt_team_xx.team_photos_limit();

-- a family asks for an approved photo to come down: hidden from everyone but the coaches straight away
create or replace function tt_team_xx.flag_team_photo(p_id uuid) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if not (tt_team_xx.is_family() or tt_team_xx.is_coach()) then raise exception 'Sign in with your family code first'; end if;
  update tt_team_xx.team_photos set flagged = true, status = 'waiting' where id = p_id and status = 'approved';
end $$;

alter table tt_team_xx.team_photos enable row level security;
drop policy if exists "coaches and families see team photos" on tt_team_xx.team_photos;
create policy "coaches and families see team photos" on tt_team_xx.team_photos for select to authenticated
  using (tt_team_xx.is_coach() or (tt_team_xx.is_family() and (status = 'approved' or uploader = auth.uid())));
drop policy if exists "coaches and families add team photos" on tt_team_xx.team_photos;
create policy "coaches and families add team photos" on tt_team_xx.team_photos for insert to authenticated
  with check (uploader = auth.uid() and (tt_team_xx.is_coach()
    or (tt_team_xx.is_family() and not by_coach and not flagged and checked is null)));
drop policy if exists "coaches change team photos" on tt_team_xx.team_photos;
create policy "coaches change team photos" on tt_team_xx.team_photos for update to authenticated
  using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
drop policy if exists "coaches and uploaders delete team photos" on tt_team_xx.team_photos;
create policy "coaches and uploaders delete team photos" on tt_team_xx.team_photos for delete to authenticated
  using (tt_team_xx.is_coach() or (uploader = auth.uid() and tt_team_xx.is_family()));
revoke all on tt_team_xx.team_photos from anon, public;
grant select, insert, update, delete on tt_team_xx.team_photos to authenticated;
revoke execute on function tt_team_xx.is_family(), tt_team_xx.can_see_team_photo(text), tt_team_xx.team_photos_limit(), tt_team_xx.flag_team_photo(uuid) from public, anon;
grant execute on function tt_team_xx.is_family(), tt_team_xx.can_see_team_photo(text), tt_team_xx.flag_team_photo(uuid) to authenticated;

-- videos (added 2026-11-21): the phone's own MP4 / MOV file, up to 50 MB, with a JPEG thumbnail made from it.
-- The site blanks out the file's metadata (where it was filmed) before upload. Photos have kind 'photo'.
alter table tt_team_xx.team_photos add column if not exists kind text not null default 'photo';
alter table tt_team_xx.team_photos add column if not exists secs int;                -- a video's length in seconds
alter table tt_team_xx.team_photos drop constraint if exists team_photos_kind_check;
alter table tt_team_xx.team_photos add constraint team_photos_kind_check check (kind in ('photo', 'video'));

-- the files: a private bucket (public = false), JPEG photos and phone videos up to 50 MB
-- (the project's Storage > Settings > Global file size limit must be at least 50 MB too)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tt_team_xx-team-photos', 'tt_team_xx-team-photos', false, 52428800, array['image/jpeg', 'video/mp4', 'video/quicktime', 'video/3gpp'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/quicktime', 'video/3gpp'];
drop policy if exists "tt_team_xx families see team-photos" on storage.objects;
create policy "tt_team_xx families see team-photos" on storage.objects for select to authenticated
  using (bucket_id = 'tt_team_xx-team-photos' and tt_team_xx.can_see_team_photo(name));
drop policy if exists "tt_team_xx families upload team-photos" on storage.objects;
create policy "tt_team_xx families upload team-photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'tt_team_xx-team-photos' and (tt_team_xx.is_coach() or tt_team_xx.is_family()));
drop policy if exists "tt_team_xx families delete team-photos" on storage.objects;
create policy "tt_team_xx families delete team-photos" on storage.objects for delete to authenticated
  using (bucket_id = 'tt_team_xx-team-photos' and (tt_team_xx.is_coach() or (owner_id = auth.uid()::text and tt_team_xx.is_family())));

-- ===================== 34_training_only.sql =====================
-- Added 2026-11-07: Training-only players. Safe to re-run.
-- Run it once on every team's database (for a team in its own schema: tools/team_schema_sql.py <schema> --only 34_training_only.sql).
-- Needs 16_availability_alerts.sql.
-- A training-only player (players.training = true) is in the squad for training: family code, training availability,
-- training reminders, birthdays and kit sizes all work. They are left out of everything to do with games: game and
-- tournament availability, Pick squad, the live match screen, stats, votes and graphics. A coach sets it on the
-- Squad page (In squad / Training only / Left). For a new player who isn't registered to play games yet.
alter table tt_team_xx.players add column if not exists training boolean not null default false;

-- as in 16_availability_alerts.sql, but a game reminder (p_match) skips training-only players
create or replace function tt_team_xx.avail_reminder_targets(p_match text, p_day date)
returns table(endpoint text, p256dh text, auth text, kids text[])
language sql stable security definer set search_path = tt_team_xx as $$
  with waiting as (
    select p.id, p.name, p.num from tt_team_xx.players p
    where p.current
      and not (p_match is not null and p.training)
      and not (p_match is not null and exists (select 1 from tt_team_xx.availability a where a.match_id = p_match and a.player = p.name))
      and not (p_day is not null and exists (select 1 from tt_team_xx.training_availability t where t.day = p_day and t.player = p.name))
  )
  select s.endpoint, s.p256dh, s.auth, x.kids
  from tt_team_xx.push_subs s
  cross join lateral (
    select count(*) as linked,
           coalesce(array_agg(w.name order by w.num nulls last, w.name) filter (where w.id is not null), '{}') as kids
    from tt_team_xx.parent_links l
    join tt_team_xx.players p on p.id = l.player_id and p.current
    left join waiting w on w.id = p.id
    where s.uid is not null and l.uid = s.uid
  ) x
  where s.reminders and not s.coach
    and x.linked > 0 and cardinality(x.kids) > 0;   -- only phones signed in with a family code (Sean, 31 Oct)
$$;
revoke all on function tt_team_xx.avail_reminder_targets(text, date) from public, anon, authenticated;

-- ===================== 35_tournament_details.sql =====================
-- Added 2026-11-08: tournament details for parents. Safe to re-run.
-- Run it once on every team's database (for a team in its own schema: tools/team_schema_sql.py <schema> --only 35_tournament_details.sql).
-- tournaments.matchday holds what parents need on the day, like matches.matchday does for a game:
-- {meet, finish, where, kit, bring, address, postcode, parking, cost, notice}. Coaches set it on Edit tournament;
-- everyone can read it (tournament card, home page, ?tour= page, parents' message). Tournament games use the
-- tournament's meet time, kit and postcode unless the game has its own.
alter table tt_team_xx.tournaments add column if not exists matchday jsonb;
notify pgrst, 'reload schema';

-- ===================== 36_coach_own_availability.sql =====================
-- Added 2026-11-11: coaches say whether THEY can make each game, tournament and training session. Safe to re-run.
-- Run it on every team's database (and for every team schema, tools/team_schema_sql.py --only 36_coach_own_availability.sql).
-- Players' answers stay in availability / training_availability. This is the coaches' own answers, one row per coach
-- per thing: item is the match id for a game, "t:<tournament id>" for a tournament, "tr:<yyyy-mm-dd>" for training.
-- Only signed-in coaches can see or set them, and only through the functions below.
alter table tt_team_xx.coaches add column if not exists name text;   -- first name shown to the other coaches

create table if not exists tt_team_xx.coach_availability (
  item    text not null,
  email   text not null,
  status  text not null check (status in ('yes','no','maybe')),
  updated timestamptz not null default now(),
  primary key (item, email));
alter table tt_team_xx.coach_availability enable row level security;   -- no policies: functions only
revoke all on tt_team_xx.coach_availability from anon, authenticated;

-- every coach's answers for things still to come, with the name they gave (blank = use the email)
create or replace function tt_team_xx.coach_availability_list()
returns table(item text, email text, name text, status text)
language sql stable security definer set search_path = tt_team_xx as $$
  select a.item, a.email, coalesce(c.name, ''), a.status
  from tt_team_xx.coach_availability a left join tt_team_xx.coaches c on c.email = a.email
  where tt_team_xx.is_coach()
    and (case when a.item like 'tr:%' then substr(a.item, 4) >= to_char(current_date - 1, 'YYYY-MM-DD')
              when a.item like 't:%' then exists (select 1 from tt_team_xx.tournaments t where t.id = substr(a.item, 3)
                                                  and coalesce(t.date, current_date) >= current_date - 7)
              else exists (select 1 from tt_team_xx.matches m where m.id = a.item and m.date >= current_date - 1) end);
$$;

-- the team's coaches and their names, so the site can show who hasn't answered yet
create or replace function tt_team_xx.coach_team()
returns table(email text, name text)
language sql stable security definer set search_path = tt_team_xx as $$
  select c.email, coalesce(c.name, '') from tt_team_xx.coaches c where tt_team_xx.is_coach() order by c.email;
$$;

-- the signed-in coach answers for themselves; p_status null or '' clears the answer
create or replace function tt_team_xx.set_coach_availability(p_item text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(auth.jwt() ->> 'email'); d date;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can do this'; end if;
  if coalesce(p_status, '') = '' then delete from tt_team_xx.coach_availability where item = p_item and email = em; return; end if;
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if p_item like 'tr:%' then
    begin d := substr(p_item, 4)::date; exception when others then raise exception 'unknown training session'; end;
    if d < current_date - 1 or d > current_date + 120 then raise exception 'unknown training session'; end if;
  elsif p_item like 't:%' then
    if not exists (select 1 from tt_team_xx.tournaments where id = substr(p_item, 3)) then raise exception 'unknown tournament'; end if;
  elsif not exists (select 1 from tt_team_xx.matches where id = p_item and date >= current_date - 1) then
    raise exception 'unknown fixture';
  end if;
  insert into tt_team_xx.coach_availability(item, email, status, updated) values (p_item, em, p_status, now())
  on conflict (item, email) do update set status = excluded.status, updated = now();
end $$;

-- the name other coaches see next to your answers (also saved on sister sites that share the coach list)
create or replace function tt_team_xx.set_my_coach_name(p_name text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(auth.jwt() ->> 'email'); nm text := nullif(left(trim(coalesce(p_name, '')), 40), ''); s text;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can do this'; end if;
  update tt_team_xx.coaches set name = nm where email = em;
  if to_regclass('tt_team_xx.coach_share') is not null then
    for s in execute 'select schema_name from tt_team_xx.coach_share' loop
      if to_regclass(format('%I.coaches', s)) is not null then
        execute format('alter table %I.coaches add column if not exists name text', s);
        execute format('update %I.coaches set name = $1 where email = $2', s) using nm, em;
      end if;
    end loop;
  end if;
end $$;

revoke execute on function tt_team_xx.coach_availability_list(), tt_team_xx.coach_team(), tt_team_xx.set_coach_availability(text, text), tt_team_xx.set_my_coach_name(text) from public, anon;
grant execute on function tt_team_xx.coach_availability_list(), tt_team_xx.coach_team(), tt_team_xx.set_coach_availability(text, text), tt_team_xx.set_my_coach_name(text) to authenticated;

-- ===================== 37_coach_roles.sql =====================
-- Added 2026-11-11: each login on the coaches list says whether they coach at games and training, or are an admin
-- (they run the site but don't come to games, e.g. a club secretary). Safe to re-run. Run it on every team's
-- database (and for every team schema, tools/team_schema_sql.py --only 37_coach_roles.sql).
-- Admins keep everything a coach can do on the site; they just aren't asked whether they can make each game or
-- training session, and they don't show in the coaches' "not answered yet" list. Blank = not chosen yet (shown as a coach).
alter table tt_team_xx.coaches add column if not exists coach_role text check (coach_role in ('coach','admin'));

drop function if exists tt_team_xx.coach_team();
create or replace function tt_team_xx.coach_team()
returns table(email text, name text, role text)
language sql stable security definer set search_path = tt_team_xx as $$
  select c.email, coalesce(c.name, ''), coalesce(c.coach_role, '') from tt_team_xx.coaches c where tt_team_xx.is_coach() order by c.email;
$$;

-- the signed-in login says what they are (also saved on sister sites that share the coach list)
create or replace function tt_team_xx.set_my_coach_role(p_role text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(auth.jwt() ->> 'email'); s text;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can do this'; end if;
  if p_role not in ('coach','admin') then raise exception 'bad role'; end if;
  update tt_team_xx.coaches set coach_role = p_role where email = em;
  if p_role = 'admin' then delete from tt_team_xx.coach_availability where email = em; end if;
  if to_regclass('tt_team_xx.coach_share') is not null then
    for s in execute 'select schema_name from tt_team_xx.coach_share' loop
      if to_regclass(format('%I.coaches', s)) is not null then
        execute format('alter table %I.coaches add column if not exists coach_role text', s);
        execute format('update %I.coaches set coach_role = $1 where email = $2', s) using p_role, em;
      end if;
    end loop;
  end if;
end $$;

revoke execute on function tt_team_xx.coach_team(), tt_team_xx.set_my_coach_role(text) from public, anon;
grant execute on function tt_team_xx.coach_team(), tt_team_xx.set_my_coach_role(text) to authenticated;

-- ===================== 38_team_staff.sql =====================
-- Added 2026-11-11: Coaches and managers on the Squad page, each with a name, a role and a photo, like the players. Safe to re-run.
-- Run it once on every team's database (for a team in its own schema: tools/team_schema_sql.py <schema> --only 38_team_staff.sql).
-- Everyone can see this list (it's shown on the Squad and Players pages, the same as player photos). Only the team's
-- signed-in coaches can add, change or remove people. It's a display list only: it doesn't give anyone a coach sign-in
-- (that's the coaches table, from Team setup), and it never holds an email address.
create table if not exists tt_team_xx.team_staff(
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  role text not null default 'Coach' check (length(role) <= 40),
  img text check (img is null or length(img) < 400000),   -- small square JPEG data URL, made on the phone (300px)
  sort int not null default 0,
  updated timestamptz not null default now()
);
alter table tt_team_xx.team_staff enable row level security;
drop policy if exists "everyone reads staff" on tt_team_xx.team_staff;
create policy "everyone reads staff" on tt_team_xx.team_staff for select using (true);
drop policy if exists "coaches write staff" on tt_team_xx.team_staff;
create policy "coaches write staff" on tt_team_xx.team_staff for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
grant select on tt_team_xx.team_staff to anon, authenticated;
grant insert, update, delete on tt_team_xx.team_staff to authenticated;

-- ===================== 39_coach_notes.sql =====================
-- Added 2026-11-16: coaches' own notes for the Data hub and match pages. Safe to re-run.
-- Run it once on every team's database (for a team in its own schema: tools/team_schema_sql.py <schema> --only 39_coach_notes.sql).
-- One row per (kind, k), with a small JSON body:
--   kind 'fc'  four corner wheel, k = player|term ("Isobel|Autumn 2026-27"), data = {tech, phys, psych, soc: 1-5, note}
--   kind 'pos' where a player can play, k = player, data = {z: [zone numbers]}
--   kind 'opp' notes on an opposition, k = their name in lower case, data = {t: notes, at: date}
-- COACHES ONLY: visitors (anon) have no rights at all, and parents signed in with a family code are "authenticated" but
-- is_coach() is false for them, so the rules refuse them too.
create table if not exists tt_team_xx.coach_notes(
  kind    text not null check (kind in ('fc','pos','opp')),
  k       text not null check (length(btrim(k)) between 1 and 120),
  data    jsonb not null default '{}'::jsonb check (length(data::text) < 4000),
  updated timestamptz not null default now(),
  primary key (kind, k)
);
alter table tt_team_xx.coach_notes enable row level security;
drop policy if exists "coaches only read notes" on tt_team_xx.coach_notes;
create policy "coaches only read notes" on tt_team_xx.coach_notes for select to authenticated using (tt_team_xx.is_coach());
drop policy if exists "coaches only write notes" on tt_team_xx.coach_notes;
create policy "coaches only write notes" on tt_team_xx.coach_notes for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.coach_notes from anon, public;
grant select, insert, update, delete on tt_team_xx.coach_notes to authenticated;

-- ===================== 40_cheer_name_required.sql =====================
-- Every cheer now needs the sender's first name (16 Nov 2026). Same send_cheer as 13_cheers.sql, plus the name check.
-- Safe to run more than once.

create or replace function tt_team_xx.send_cheer(p_match text, p_voter text, p_cheer int, p_name text)
returns bigint language plpgsql security definer set search_path = tt_team_xx as $$
declare d date; today date := (now() at time zone 'Europe/London')::date;
        n text := left(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[^A-Za-zÀ-ÖØ-öø-ÿ'' -]', '', 'g'), '\s+', ' ', 'g')), 20);
        new_id bigint;
begin
  if (select muted from tt_team_xx.cheer_settings where id = 1) then raise exception 'Cheers are off for this team'; end if;
  if n = '' then raise exception 'Add your first name'; end if;
  if p_cheer is null or p_cheer < 0 or p_cheer > 49 then raise exception 'Pick a cheer'; end if;
  if p_voter is null or length(p_voter) not between 8 and 64 then raise exception 'This phone can''t send cheers'; end if;
  select date into d from tt_team_xx.matches where id = p_match;
  if d is null or d < today or d > today + 7 then raise exception 'Cheers open a week before the game'; end if;
  delete from tt_team_xx.cheers where at < now() - interval '30 days';
  if (select count(*) from tt_team_xx.cheers where voter = p_voter and at > now() - interval '10 minutes') >= 3 then
    raise exception 'Slow down: 3 cheers every 10 minutes';
  end if;
  if (select count(*) from tt_team_xx.cheers where match_id = p_match and at > now() - interval '1 minute') >= 30
     or (select count(*) from tt_team_xx.cheers where match_id = p_match) >= 200 then
    raise exception 'Lots of cheers already. Try again later';
  end if;
  insert into tt_team_xx.cheers(match_id, cheer, name, voter) values (p_match, p_cheer, nullif(n, ''), p_voter) returning id into new_id;
  return new_id;
end $$;

-- ===================== 42_formations.sql =====================
-- Added 2026-11-19: coaches' own formations (Live match line-ups and the tactics board). Safe to re-run.
-- Run it once on every team's database (for a team in its own schema: tools/team_schema_sql.py <schema> --only 42_formations.sql).
-- One row per formation: name (what the button says) and data = {label: ["GK","LB",...], xy: [[x,y],...]}, keeper first.
-- Everyone can READ them, because parents' match pages draw the line-up in the formation the coach picked.
-- Only coaches can add, change or delete them. Nothing about any child is stored here.
create table if not exists tt_team_xx.formations(
  name    text primary key check (length(btrim(name)) between 1 and 18),
  data    jsonb not null default '{}'::jsonb check (length(data::text) < 2000),
  updated timestamptz not null default now()
);
alter table tt_team_xx.formations enable row level security;
drop policy if exists "everyone reads formations" on tt_team_xx.formations;
create policy "everyone reads formations" on tt_team_xx.formations for select using (true);
drop policy if exists "coaches write formations" on tt_team_xx.formations;
create policy "coaches write formations" on tt_team_xx.formations for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke insert, update, delete, truncate on tt_team_xx.formations from anon;
grant select on tt_team_xx.formations to anon, authenticated;
grant insert, update, delete on tt_team_xx.formations to authenticated;

-- ===================== 43_coach_invites.sql =====================
-- Added 2026-11-25: coach invite links. Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 43_coach_invites.sql).
-- A coach (or we, for a new team) makes a one-off link like <site>?invite=<code> and sends it on WhatsApp, so nobody
-- needs to know the new coach's email first. Whoever opens it types their own email: that email goes on this team's
-- coaches list and the usual sign-in email follows. Each code works ONCE (the same email may use it again), and runs
-- out after 30 days. Codes are 20 random hex characters. Nobody can list or read the codes through the site.
create table if not exists tt_team_xx.coach_invites(
  code     text primary key check (code ~ '^[0-9a-f]{20}$'),
  note     text not null default '' check (length(note) <= 80),   -- who it's for, e.g. "Mark"
  made_by  text not null default '',
  created  timestamptz not null default now(),
  expires  timestamptz not null default now() + interval '30 days',
  used_by  text,
  used_at  timestamptz
);
alter table tt_team_xx.coach_invites enable row level security;   -- no policies: only the two functions below touch it
revoke all on tt_team_xx.coach_invites from anon, authenticated;

-- a signed-in coach makes a link; resolves the code
create or replace function tt_team_xx.make_coach_invite(p_note text default '') returns text
language plpgsql security definer set search_path = tt_team_xx as $$
declare c text := substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 20);
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can invite coaches'; end if;
  insert into tt_team_xx.coach_invites (code, note, made_by) values (c, left(coalesce(p_note, ''), 80), lower(coalesce(auth.jwt() ->> 'email', '')));
  return c;
end $$;
revoke execute on function tt_team_xx.make_coach_invite(text) from public, anon;
grant execute on function tt_team_xx.make_coach_invite(text) to authenticated;

-- anyone with the link: puts their email on the coaches list if the code is unused and in date
create or replace function tt_team_xx.redeem_coach_invite(p_code text, p_email text) returns boolean
language plpgsql security definer set search_path = tt_team_xx as $$
declare e text := lower(trim(coalesce(p_email, '')));
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or coalesce(p_code, '') !~ '^[0-9a-f]{20}$' then return false; end if;
  update tt_team_xx.coach_invites set used_by = e, used_at = now() where code = p_code and used_at is null and expires > now();
  if not found then
    return exists (select 1 from tt_team_xx.coach_invites where code = p_code and used_by = e);   -- the same person again
  end if;
  insert into tt_team_xx.coaches (email) values (e) on conflict do nothing;
  return true;
end $$;
revoke execute on function tt_team_xx.redeem_coach_invite(text, text) from public;
grant execute on function tt_team_xx.redeem_coach_invite(text, text) to anon, authenticated;

-- ===================== 44_coach_extras.sql =====================
-- Added 2026-11-25: team announcements, certificate levels, session plans, matchday checklists and coach permissions.
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 44_coach_extras.sql).
-- The site works before this is run: each new card says it isn't switched on yet.

-- 1. Announcements (the noticeboard). A coach writes a note for every family (player = null) or for one family
--    (player = that child's first name). Team-wide notes are for everyone who opens the site, like the training details.
--    A note for one family is only for the coaches and the phones signed in with that child's family code.
create table if not exists tt_team_xx.team_notices(
  id      text primary key check (id ~ '^[a-z0-9-]{4,60}$'),
  kind    text not null default 'news' check (kind in ('news','cancel','kit','event','reminder')),
  title   text not null check (length(btrim(title)) between 1 and 80),
  body    text not null default '' check (length(body) <= 1500),
  player  text check (player is null or length(player) <= 60),
  pinned  boolean not null default false,
  expires date,
  author  text not null default '',
  created timestamptz not null default now()
);
alter table tt_team_xx.team_notices enable row level security;
create or replace function tt_team_xx.my_child_names() returns setof text
language sql stable security definer set search_path = tt_team_xx as $$
  select p.name from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id where auth.uid() is not null and l.uid = auth.uid();
$$;
revoke execute on function tt_team_xx.my_child_names() from public;
grant execute on function tt_team_xx.my_child_names() to anon, authenticated;
drop policy if exists "notices read" on tt_team_xx.team_notices;
create policy "notices read" on tt_team_xx.team_notices for select to anon, authenticated
  using (player is null or tt_team_xx.is_coach() or player in (select tt_team_xx.my_child_names()));
drop policy if exists "notices coaches write" on tt_team_xx.team_notices;
create policy "notices coaches write" on tt_team_xx.team_notices for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.team_notices from anon, public;
grant select on tt_team_xx.team_notices to anon;
grant select, insert, update, delete on tt_team_xx.team_notices to authenticated;

-- the phones to tell about a note for one family: phones signed in with that child's family code (never coaches' phones)
create or replace function tt_team_xx.notice_targets(p_player text)
returns table(endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = tt_team_xx as $$
  select distinct s.endpoint, s.p256dh, s.auth from tt_team_xx.push_subs s
  join tt_team_xx.parent_links l on l.uid = s.uid join tt_team_xx.players p on p.id = l.player_id
  where s.uid is not null and not s.coach and p.name = p_player;
$$;
revoke all on function tt_team_xx.notice_targets(text) from public, anon, authenticated;

-- 2. Small team settings anyone may read (nothing private goes here): certificate levels ("certs").
create table if not exists tt_team_xx.team_prefs(
  k       text primary key check (k in ('certs')),
  v       jsonb not null default '{}'::jsonb check (length(v::text) < 6000),
  updated timestamptz not null default now()
);
alter table tt_team_xx.team_prefs enable row level security;
drop policy if exists "prefs read" on tt_team_xx.team_prefs;
create policy "prefs read" on tt_team_xx.team_prefs for select to anon, authenticated using (true);
drop policy if exists "prefs coaches write" on tt_team_xx.team_prefs;
create policy "prefs coaches write" on tt_team_xx.team_prefs for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.team_prefs from anon, public;
grant select on tt_team_xx.team_prefs to anon;
grant select, insert, update, delete on tt_team_xx.team_prefs to authenticated;

-- 3. Coaches' notes gain two kinds (still coaches only, see 39_coach_notes.sql):
--    'plan' a training session plan, k = the date (yyyy-mm-dd), data = {focus, mins, blocks:[{id, title, mins, note}], note}
--    'chk'  a matchday checklist, k = "_list" (the team's list) or a match id (what's been ticked for that game)
do $$ begin
  if to_regclass('tt_team_xx.coach_notes') is not null then
    alter table tt_team_xx.coach_notes drop constraint if exists coach_notes_kind_check;
    alter table tt_team_xx.coach_notes add constraint coach_notes_kind_check check (kind in ('fc','pos','opp','plan','chk'));
  end if;
end $$;

-- 4. Coach permissions. Each login on the coaches list is a manager, coach, assistant coach or admin.
--    While nobody is a manager, everyone keeps doing everything (how it worked before). Once there's a manager, only
--    managers can add or remove coaches, make invite links or change anyone's role; the site also keeps team setup,
--    sponsors, the fundraiser and deleting games or players to managers, and assistants to the matchday jobs.
alter table tt_team_xx.coaches add column if not exists coach_role text;
alter table tt_team_xx.coaches drop constraint if exists coaches_coach_role_check;
alter table tt_team_xx.coaches add constraint coaches_coach_role_check check (coach_role in ('manager','coach','assistant','admin'));

create or replace function tt_team_xx.has_manager() returns boolean
language sql stable security definer set search_path = tt_team_xx as $$ select exists (select 1 from tt_team_xx.coaches where coach_role = 'manager'); $$;
create or replace function tt_team_xx.is_manager() returns boolean
language sql stable security definer set search_path = tt_team_xx as $$
  select exists (select 1 from tt_team_xx.coaches where email = lower(auth.jwt() ->> 'email') and coach_role = 'manager');
$$;
revoke execute on function tt_team_xx.has_manager(), tt_team_xx.is_manager() from public;
grant execute on function tt_team_xx.has_manager(), tt_team_xx.is_manager() to anon, authenticated;

-- the database itself refuses a non-manager changing the list once there's a manager. Run from the SQL editor (no sign-in),
-- by an invite link (the new coach adds their own email) or on yourself, it's allowed.
create or replace function tt_team_xx.coaches_guard() returns trigger
language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', '')); target text := lower(coalesce(case when tg_op = 'DELETE' then old.email else new.email end, ''));
begin
  if em = '' or em = target or not exists (select 1 from tt_team_xx.coaches where coach_role = 'manager') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'UPDATE' and new.coach_role is not distinct from old.coach_role then return new; end if;
  if not exists (select 1 from tt_team_xx.coaches where email = em and coach_role = 'manager') then
    raise exception 'Only the team''s managers can change the coaches list';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists coaches_guard on tt_team_xx.coaches;
create trigger coaches_guard before insert or update or delete on tt_team_xx.coaches for each row execute function tt_team_xx.coaches_guard();

-- a manager (or anyone, while there isn't one) sets a login's role. You can't make yourself a manager once there is one,
-- and the last manager can't step down (so the team is never left with nobody in charge).
create or replace function tt_team_xx.set_coach_role(p_email text, p_role text) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', '')); who text := lower(trim(coalesce(p_email, ''))); s text;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can do this'; end if;
  if p_role not in ('manager','coach','assistant','admin') then raise exception 'bad role'; end if;
  if tt_team_xx.has_manager() and not tt_team_xx.is_manager() then raise exception 'Only the team''s managers can change roles'; end if;
  if p_role <> 'manager' and exists (select 1 from tt_team_xx.coaches where email = who and coach_role = 'manager')
     and (select count(*) from tt_team_xx.coaches where coach_role = 'manager') = 1 then
    raise exception 'The team needs at least one manager';
  end if;
  update tt_team_xx.coaches set coach_role = p_role where email = who;
  if not found then raise exception 'Not on the coaches list'; end if;
  if p_role = 'admin' and to_regclass('tt_team_xx.coach_availability') is not null then delete from tt_team_xx.coach_availability where email = who; end if;
  if to_regclass('tt_team_xx.coach_share') is not null then
    for s in execute 'select schema_name from tt_team_xx.coach_share' loop
      if to_regclass(format('%I.coaches', s)) is not null then
        execute format('alter table %I.coaches add column if not exists coach_role text', s);
        execute format('update %I.coaches set coach_role = $1 where email = $2', s) using p_role, who;
      end if;
    end loop;
  end if;
end $$;
revoke execute on function tt_team_xx.set_coach_role(text, text) from public, anon;
grant execute on function tt_team_xx.set_coach_role(text, text) to authenticated;

-- your own role: coach or admin as before, or assistant, only while the team has no manager. After that a manager sets it.
create or replace function tt_team_xx.set_my_coach_role(p_role text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare em text := lower(auth.jwt() ->> 'email'); s text;
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can do this'; end if;
  if p_role not in ('coach','admin','assistant') then raise exception 'bad role'; end if;
  if tt_team_xx.has_manager() then raise exception 'Ask a manager to change your role'; end if;
  update tt_team_xx.coaches set coach_role = p_role where email = em;
  if p_role = 'admin' and to_regclass('tt_team_xx.coach_availability') is not null then delete from tt_team_xx.coach_availability where email = em; end if;
  if to_regclass('tt_team_xx.coach_share') is not null then
    for s in execute 'select schema_name from tt_team_xx.coach_share' loop
      if to_regclass(format('%I.coaches', s)) is not null then
        execute format('alter table %I.coaches add column if not exists coach_role text', s);
        execute format('update %I.coaches set coach_role = $1 where email = $2', s) using p_role, em;
      end if;
    end loop;
  end if;
end $$;
revoke execute on function tt_team_xx.set_my_coach_role(text) from public, anon;
grant execute on function tt_team_xx.set_my_coach_role(text) to authenticated;

-- invite links: managers only once there's a manager
create or replace function tt_team_xx.make_coach_invite(p_note text default '') returns text
language plpgsql security definer set search_path = tt_team_xx as $$
declare c text := substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 20);
begin
  if not tt_team_xx.is_coach() then raise exception 'Only coaches can invite coaches'; end if;
  if tt_team_xx.has_manager() and not tt_team_xx.is_manager() then raise exception 'Only the team''s managers can invite coaches'; end if;
  insert into tt_team_xx.coach_invites (code, note, made_by) values (c, left(coalesce(p_note, ''), 80), lower(coalesce(auth.jwt() ->> 'email', '')));
  return c;
end $$;
revoke execute on function tt_team_xx.make_coach_invite(text) from public, anon;
grant execute on function tt_team_xx.make_coach_invite(text) to authenticated;

-- ===================== 45_app_push.sql =====================
-- Added 2026-11-26: match alerts in the Touchline Tales app (App Store / Google Play, see app/README.md). Safe to re-run.
-- Run it once on every team's database (for a team in its own schema:
-- tools/team_schema_sql.py <schema> --only 45_app_push.sql). Sites work the same before and after.
--
-- Inside the app, web push isn't available, so the phone gets alerts through Firebase Cloud Messaging instead.
-- Its FCM token is stored in push_subs exactly like a web push phone, with the endpoint "app:fcm:<token>"
-- (p256dh holds "ios" or "android", auth holds "app"), so every alert choice and family-code rule works unchanged.
-- The notify edge function sends "app:fcm:" rows through FCM (secret FCM_SERVICE_ACCOUNT).

create or replace function tt_team_xx.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_reminders boolean, p_live boolean)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare host text := substring(p_endpoint from '^https://([^/:]+)/');
begin
  if length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'Not a push address';
  end if;
  if p_endpoint like 'app:fcm:%' then
    -- an FCM registration token: letters, digits and - _ : only
    -- (Postgres regexes allow at most {,255} repeats, so the length is checked separately)
    if p_endpoint !~ '^app:fcm:[A-Za-z0-9_:-]+$' or length(p_endpoint) not between 28 and 408 then raise exception 'Not a push address'; end if;
  elsif host is null
     or not (host = 'fcm.googleapis.com' or host like '%.push.services.mozilla.com' or host = 'web.push.apple.com'
             or host like '%.push.apple.com' or host like '%.notify.windows.com') then
    raise exception 'Not a push address';
  end if;
  insert into tt_team_xx.push_subs (endpoint, p256dh, auth, reminders, live)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_reminders, true), coalesce(p_live, true))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
    reminders = excluded.reminders, live = excluded.live;
end $$;
revoke all on function tt_team_xx.push_subscribe(text, text, text, boolean, boolean) from public;
grant execute on function tt_team_xx.push_subscribe(text, text, text, boolean, boolean) to anon, authenticated;

-- ===================== 46_team_events.sql =====================
-- Added 2026-11-26: team events in the diary (presentation night, fundraiser, Christmas party, team social, meeting...).
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 46_team_events.sql), then redeploy the
-- notify and calendar edge functions. The site works before this is run: the Add an event button says it isn't on yet.
--
-- An event shows in Fixtures with the games, tournaments and training, on the home page while it's coming up, and in the
-- calendar feed. Like the fixtures and the training details, events are for anyone with the link (no names in them).
-- With "Ask who's coming" on, parents answer Yes/Maybe/No for their child in the usual availability table with
-- match_id "e:<event id>", so the coach counts, Set answers, Chase replies, Ask by push and coach alerts work the same
-- way as games. Training-only players are asked too (a party is for everyone).

create table if not exists tt_team_xx.team_events(
  id      text primary key check (id ~ '^[a-z0-9-]{4,60}$'),
  kind    text not null default 'other' check (kind in ('presentation','fundraiser','party','social','meeting','other')),
  title   text not null check (length(btrim(title)) between 1 and 80),
  date    date not null,
  start   text not null default '' check (length(start) <= 5),
  finish  text not null default '' check (length(finish) <= 5),
  venue   text not null default '' check (length(venue) <= 160),
  cost    text not null default '' check (length(cost) <= 60),
  details text not null default '' check (length(details) <= 1500),
  rsvp    boolean not null default true,
  created timestamptz not null default now(),
  updated timestamptz not null default now()
);
alter table tt_team_xx.team_events enable row level security;
drop policy if exists "events read" on tt_team_xx.team_events;
create policy "events read" on tt_team_xx.team_events for select to anon, authenticated using (true);
drop policy if exists "events coaches write" on tt_team_xx.team_events;
create policy "events coaches write" on tt_team_xx.team_events for all to authenticated using (tt_team_xx.is_coach()) with check (tt_team_xx.is_coach());
revoke all on tt_team_xx.team_events from anon, public;
grant select on tt_team_xx.team_events to anon;
grant select, insert, update, delete on tt_team_xx.team_events to authenticated;

-- availability answers now also take "e:<event id>" (an event that asks who's coming, until the day after)
create or replace function tt_team_xx.set_availability(p_match text, p_player text, p_status text)
returns void language plpgsql security definer set search_path = tt_team_xx as $$
declare c boolean := tt_team_xx.is_coach();
begin
  if p_status not in ('yes','no','maybe') then raise exception 'bad status'; end if;
  if not (c or tt_team_xx.is_parent_of(p_player) or not tt_team_xx.parents_required()) then
    raise exception 'Sign in with your family code first';
  end if;
  if p_match like 't:%' then
    if not exists (select 1 from tt_team_xx.tournaments where id = substr(p_match, 3)
                   and greatest(date, end_date) >= current_date - 1) then raise exception 'unknown fixture'; end if;
  elsif p_match like 'e:%' then
    if not exists (select 1 from tt_team_xx.team_events where id = substr(p_match, 3) and rsvp
                   and date >= current_date - 1) then raise exception 'unknown fixture'; end if;
  elsif not exists (select 1 from tt_team_xx.matches where id = p_match and date >= current_date - 1) then raise exception 'unknown fixture'; end if;
  if not exists (select 1 from tt_team_xx.players where name = p_player and current) then raise exception 'unknown player'; end if;
  insert into tt_team_xx.availability(match_id, player, status, updated, by_coach) values (p_match, p_player, p_status, now(), c)
  on conflict (match_id, player) do update set status = excluded.status, updated = now(), by_coach = excluded.by_coach;
end $$;
grant execute on function tt_team_xx.set_availability(text,text,text) to anon, authenticated;

-- "Ask by push" for an event also reaches families of training-only players (34_training_only.sql left them out of games)
create or replace function tt_team_xx.avail_reminder_targets(p_match text, p_day date)
returns table(endpoint text, p256dh text, auth text, kids text[])
language sql stable security definer set search_path = tt_team_xx as $$
  with waiting as (
    select p.id, p.name, p.num from tt_team_xx.players p
    where p.current
      and not (p_match is not null and p_match not like 'e:%' and p.training)
      and not (p_match is not null and exists (select 1 from tt_team_xx.availability a where a.match_id = p_match and a.player = p.name))
      and not (p_day is not null and exists (select 1 from tt_team_xx.training_availability t where t.day = p_day and t.player = p.name))
  )
  select s.endpoint, s.p256dh, s.auth, x.kids
  from tt_team_xx.push_subs s
  cross join lateral (
    select count(*) as linked,
           coalesce(array_agg(w.name order by w.num nulls last, w.name) filter (where w.id is not null), '{}') as kids
    from tt_team_xx.parent_links l
    join tt_team_xx.players p on p.id = l.player_id and p.current
    left join waiting w on w.id = p.id
    where s.uid is not null and l.uid = s.uid
  ) x
  where s.reminders and not s.coach
    and x.linked > 0 and cardinality(x.kids) > 0;   -- only phones signed in with a family code (Sean, 31 Oct)
$$;
revoke all on function tt_team_xx.avail_reminder_targets(text, date) from public, anon, authenticated;
notify pgrst, 'reload schema';

-- ===================== 48_coach_views.sql =====================
-- Added 2026-11-27: how coaches use the site. Visitor counts (page_views) leave coaches' phones out, so this counts them
-- separately: one row per coach per day per part of the site (home, fixtures, live match, data hub, tactics board...),
-- with how many times they opened it. Only the coach's user id, the day, the screen name and a count are kept.
-- Nobody can read the rows from a team site; only the Touchline Tales owner page reads the totals (tt_coach_views below).
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 48_coach_views.sql).
-- The site works before this is run: the log call just fails quietly.

create table if not exists tt_team_xx.coach_views(
  day   date not null default (now() at time zone 'Europe/London')::date,
  uid   uuid not null,
  area  text not null check (area ~ '^[a-z0-9_-]{1,24}$'),
  views int not null default 1,
  last  timestamptz not null default now(),
  primary key (day, uid, area));
alter table tt_team_xx.coach_views enable row level security;   -- no policies: only the functions touch it
revoke all on tt_team_xx.coach_views from anon, authenticated;

-- the site calls this each time a signed-in coach moves to another screen
create or replace function tt_team_xx.log_coach_view(p_area text) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if auth.uid() is null or p_area is null or p_area !~ '^[a-z0-9_-]{1,24}$' or not tt_team_xx.is_coach() then return; end if;
  insert into tt_team_xx.coach_views as c (day, uid, area) values ((now() at time zone 'Europe/London')::date, auth.uid(), p_area)
  on conflict (day, uid, area) do update set views = c.views + 1, last = now();
end $$;
revoke execute on function tt_team_xx.log_coach_view(text) from public, anon;
grant execute on function tt_team_xx.log_coach_view(text) to authenticated;


-- ===================== 49_app_usage.sql =====================
-- Added 2026-11-30: tell app use apart from website use.
-- The iPhone/Android app shows the same team sites, so its visits were already counted in page_views and coach_views.
-- This adds an "app" share to both: the site passes p_app = true when it runs inside the app.
-- Counts only, as before; nothing about who.
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 49_app_usage.sql).
-- Run it BEFORE the site change goes live: an older site keeps working (p_app is optional),
-- but a newer site calling an older database would have its counts refused.

alter table tt_team_xx.page_views add column if not exists app_views int not null default 0;
alter table tt_team_xx.page_views add column if not exists app_visitors int not null default 0;

drop function if exists tt_team_xx.log_view(boolean);
create or replace function tt_team_xx.log_view(p_new boolean, p_app boolean default false)
returns void language sql security definer set search_path = tt_team_xx as $$
  insert into page_views(day, views, visitors, app_views, app_visitors)
  values ((now() at time zone 'Europe/London')::date, 1, case when p_new then 1 else 0 end,
          case when p_app then 1 else 0 end, case when p_app and p_new then 1 else 0 end)
  on conflict (day) do update set views = page_views.views + 1,
    visitors = page_views.visitors + case when p_new then 1 else 0 end,
    app_views = page_views.app_views + case when p_app then 1 else 0 end,
    app_visitors = page_views.app_visitors + case when p_app and p_new then 1 else 0 end;
$$;
revoke execute on function tt_team_xx.log_view(boolean, boolean) from public;
grant execute on function tt_team_xx.log_view(boolean, boolean) to anon, authenticated;

alter table tt_team_xx.coach_views add column if not exists app_views int not null default 0;

drop function if exists tt_team_xx.log_coach_view(text);
create or replace function tt_team_xx.log_coach_view(p_area text, p_app boolean default false) returns void
language plpgsql security definer set search_path = tt_team_xx as $$
begin
  if auth.uid() is null or p_area is null or p_area !~ '^[a-z0-9_-]{1,24}$' or not tt_team_xx.is_coach() then return; end if;
  insert into tt_team_xx.coach_views as c (day, uid, area, app_views)
  values ((now() at time zone 'Europe/London')::date, auth.uid(), p_area, case when p_app then 1 else 0 end)
  on conflict (day, uid, area) do update set views = c.views + 1, last = now(),
    app_views = c.app_views + case when p_app then 1 else 0 end;
end $$;
revoke execute on function tt_team_xx.log_coach_view(text, boolean) from public, anon;
grant execute on function tt_team_xx.log_coach_view(text, boolean) to authenticated;

-- ===================== 50_app_handover.sql =====================
-- Added 2026-11-30: moving from the website to the Touchline Tales app without starting again.
-- On an iPhone, the team site shows a "Get the app" banner. Tapping it makes a one-time handover here and copies a link
-- with its token. The app opens that link (the "Paste from the website" button on touchlinetales.club/app/), and the
-- team site, now inside the app, takes the handover:
--   * a parent's family-code sign-in carries over: the app's own sign-in is linked to the same children
--   * the phone's website alerts are switched off (the row in push_subs is deleted), and the app turns its own alerts on
--     with the same choices, so nobody gets every alert twice
-- A handover works once and runs out after 3 days. Coaches' email sign-ins never carry over.
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 50_app_handover.sql).

create table if not exists tt_team_xx.app_handover(
  token    text primary key,
  uid      uuid,                     -- the website's sign-in (a family code phone), if any
  endpoint text,                     -- the website's alert address on this phone, if alerts were on
  prefs    jsonb,                    -- which alerts were picked
  created  timestamptz not null default now()
);
alter table tt_team_xx.app_handover enable row level security;   -- no policies: only the functions below touch it
revoke all on tt_team_xx.app_handover from anon, authenticated;

create or replace function tt_team_xx.app_handover_make(p_endpoint text default null, p_prefs jsonb default null) returns text
language plpgsql volatile security definer set search_path = tt_team_xx as $$
declare t text := encode(extensions.gen_random_bytes(12), 'hex'); u uuid := auth.uid(); e text;
begin
  delete from tt_team_xx.app_handover where created < now() - interval '3 days';
  -- a little protection from one phone or script filling the table
  if (select count(*) from tt_team_xx.app_handover where created > now() - interval '1 hour') >= 300 then return null; end if;
  -- only a family code phone's sign-in carries over, never a coach's
  if u is not null and (tt_team_xx.is_coach() or not exists (select 1 from tt_team_xx.parent_links where uid = u)) then u := null; end if;
  if p_endpoint is not null then select endpoint into e from tt_team_xx.push_subs where endpoint = p_endpoint; end if;
  insert into tt_team_xx.app_handover(token, uid, endpoint, prefs)
  values (t, u, e, case when jsonb_typeof(p_prefs) = 'object' then p_prefs end);
  return t;
end $$;
revoke execute on function tt_team_xx.app_handover_make(text, jsonb) from public;
grant execute on function tt_team_xx.app_handover_make(text, jsonb) to anon, authenticated;

-- Called from inside the app. Returns null for an unknown or used token, {"signin": true} (nothing used up) when the
-- handover carries a family sign-in but the app isn't signed in yet, otherwise what carried over.
create or replace function tt_team_xx.app_handover_take(p_token text) returns json
language plpgsql volatile security definer set search_path = tt_team_xx as $$
declare h tt_team_xx.app_handover; kids text[]; moved boolean := false;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return null; end if;
  select * into h from tt_team_xx.app_handover where token = p_token and created > now() - interval '3 days';
  if h.token is null then return null; end if;
  if h.uid is not null and auth.uid() is null then return json_build_object('signin', true); end if;
  delete from tt_team_xx.app_handover where token = p_token;
  if h.uid is not null and not tt_team_xx.is_coach() and auth.uid() <> h.uid then
    insert into tt_team_xx.parent_links(uid, player_id)
      select auth.uid(), l.player_id from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
      where l.uid = h.uid and p.current
    on conflict do nothing;
  end if;
  if h.uid is not null then
    select array_agg(p.name order by p.name) into kids from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
    where l.uid = auth.uid();
  end if;
  if h.endpoint is not null then
    delete from tt_team_xx.push_subs where endpoint = h.endpoint;
    moved := found;
  end if;
  return json_build_object('kids', coalesce(kids, '{}'), 'alerts', moved, 'prefs', h.prefs);
end $$;
revoke execute on function tt_team_xx.app_handover_take(text) from public;
grant execute on function tt_team_xx.app_handover_take(text) to anon, authenticated;

-- ===================== 51_app_handover_coach.sql =====================
-- Added 2026-12-01: a coach's sign-in carries over too when moving from the website to the app (see 50_app_handover.sql).
-- On "Get the app", a signed-in coach's handover remembers who they are (coach_uid). Inside the app, the app-handover edge
-- function (supabase/functions/app-handover) swaps the token for a one-time sign-in made with Supabase's own admin tools,
-- so the app gets a sign-in of its own (the website stays signed in) without an email code.
-- Safety: a coach handover works once and only for 30 minutes, only for an email still on this team's coaches list,
-- and only the edge function (service role) can turn a token into a sign-in.
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 51_app_handover_coach.sql).

alter table tt_team_xx.app_handover add column if not exists coach_uid uuid;

create or replace function tt_team_xx.app_handover_make(p_endpoint text default null, p_prefs jsonb default null) returns text
language plpgsql volatile security definer set search_path = tt_team_xx as $$
declare t text := encode(extensions.gen_random_bytes(12), 'hex'); u uuid := auth.uid(); c uuid; e text;
begin
  delete from tt_team_xx.app_handover where created < now() - interval '3 days';
  -- a little protection from one phone or script filling the table
  if (select count(*) from tt_team_xx.app_handover where created > now() - interval '1 hour') >= 300 then return null; end if;
  if u is not null and tt_team_xx.is_coach() then c := u; u := null;                       -- a coach: carried over by the edge function
  elsif u is not null and not exists (select 1 from tt_team_xx.parent_links where uid = u) then u := null; end if;
  if p_endpoint is not null then select endpoint into e from tt_team_xx.push_subs where endpoint = p_endpoint; end if;
  insert into tt_team_xx.app_handover(token, uid, endpoint, prefs, coach_uid)
  values (t, u, e, case when jsonb_typeof(p_prefs) = 'object' then p_prefs end, c);
  return t;
end $$;
revoke execute on function tt_team_xx.app_handover_make(text, jsonb) from public;
grant execute on function tt_team_xx.app_handover_make(text, jsonb) to anon, authenticated;

-- Called from inside the app. Returns null for an unknown or used token, {"coach": true} (nothing used up) while a coach
-- sign-in waits to be carried over by the edge function, {"signin": true} (nothing used up) when the handover carries a
-- family sign-in but the app isn't signed in yet, otherwise what carried over.
create or replace function tt_team_xx.app_handover_take(p_token text) returns json
language plpgsql volatile security definer set search_path = tt_team_xx as $$
declare h tt_team_xx.app_handover; kids text[]; moved boolean := false;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return null; end if;
  select * into h from tt_team_xx.app_handover where token = p_token and created > now() - interval '3 days';
  if h.token is null then return null; end if;
  if h.coach_uid is not null then
    if h.created > now() - interval '30 minutes' and auth.uid() is distinct from h.coach_uid then return json_build_object('coach', true); end if;
    update tt_team_xx.app_handover set coach_uid = null where token = p_token;   -- run out: carry on without the coach sign-in
  end if;
  if h.uid is not null and auth.uid() is null then return json_build_object('signin', true); end if;
  delete from tt_team_xx.app_handover where token = p_token;
  if h.uid is not null and not tt_team_xx.is_coach() and auth.uid() <> h.uid then
    insert into tt_team_xx.parent_links(uid, player_id)
      select auth.uid(), l.player_id from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
      where l.uid = h.uid and p.current
    on conflict do nothing;
  end if;
  if h.uid is not null then
    select array_agg(p.name order by p.name) into kids from tt_team_xx.parent_links l join tt_team_xx.players p on p.id = l.player_id
    where l.uid = auth.uid();
  end if;
  if h.endpoint is not null then
    delete from tt_team_xx.push_subs where endpoint = h.endpoint;
    moved := found;
  end if;
  return json_build_object('kids', coalesce(kids, '{}'), 'alerts', moved, 'prefs', h.prefs, 'coach', false);
end $$;
revoke execute on function tt_team_xx.app_handover_take(text) from public;
grant execute on function tt_team_xx.app_handover_take(text) to anon, authenticated;

-- For the app-handover edge function only: uses up a coach handover and returns the coach's email,
-- or null when it's unknown, used, over 30 minutes old, or the email is no longer on the coaches list.
create or replace function tt_team_xx.app_handover_coach(p_token text) returns text
language plpgsql volatile security definer set search_path = tt_team_xx as $$
declare c uuid; e text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return null; end if;
  select coach_uid into c from tt_team_xx.app_handover
  where token = p_token and coach_uid is not null and created > now() - interval '30 minutes' for update;
  if c is null then return null; end if;
  update tt_team_xx.app_handover set coach_uid = null where token = p_token;
  if c is null then return null; end if;
  select lower(u.email) into e from auth.users u where u.id = c;
  if e is null or not exists (select 1 from tt_team_xx.coaches k where lower(k.email) = e) then return null; end if;
  return e;
end $$;
revoke execute on function tt_team_xx.app_handover_coach(text) from public, anon, authenticated;
grant execute on function tt_team_xx.app_handover_coach(text) to service_role;

-- ===================== 51_footballers.sql =====================
-- Added 2026-12-08: children's footballers (cartoon avatars) and their locker. Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 51_footballers.sql).
-- The site works before this is run: each footballer is then kept on the phone that made it.
-- WHO CAN SEE IT: the team's signed-in coaches, and a parent signed in with a family code for their own child only
-- (is_parent_of). Visitors (anon) have no rights on the table at all. It holds only choices (skin tone, hair, kit,
-- shirt number, items worn, weekly challenges done), never a photo.
create table if not exists tt_team_xx.player_avatar(
  player  text primary key check (length(btrim(player)) between 1 and 60),   -- first name, as in players.name
  look    jsonb not null default '{}'::jsonb check (pg_column_size(look) < 4000),
  updated timestamptz not null default now()
);
alter table tt_team_xx.player_avatar enable row level security;
drop policy if exists "coaches and own family read footballers" on tt_team_xx.player_avatar;
create policy "coaches and own family read footballers" on tt_team_xx.player_avatar for select to authenticated
  using (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(player));
drop policy if exists "coaches and own family write footballers" on tt_team_xx.player_avatar;
create policy "coaches and own family write footballers" on tt_team_xx.player_avatar for all to authenticated
  using (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(player)) with check (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(player));
revoke all on tt_team_xx.player_avatar from anon, public;
grant select, insert, update, delete on tt_team_xx.player_avatar to authenticated;

-- training sessions a family's own children came to (ticked off by the coaches on the Training page), for the locker.
-- Coaches read training_attendance directly; a family only ever gets its own children's days.
create or replace function tt_team_xx.my_training_attendance() returns table(day date, player text)
language sql stable security definer set search_path = tt_team_xx as $$
  select a.day, a.player from tt_team_xx.training_attendance a where a.player in (select tt_team_xx.my_child_names());
$$;
revoke execute on function tt_team_xx.my_training_attendance() from public, anon;
grant execute on function tt_team_xx.my_training_attendance() to authenticated;

-- ===================== 52_family_messages.sql =====================
-- Messages between a family and the team's coaches (15 Dec 2026). Safe to re-run.
-- One conversation per child. A phone signed in with that child's family code can read it and write as the family;
-- every coach of the team can read it and reply. Never one coach alone with one family: all the coaches see it all.
-- Nobody else can read it (not the public, not other families). Coaches can delete a message.
-- The notify function sends a push for a new message: {msg: <id>} (to the coaches, or to that family's phones).
create table if not exists tt_team_xx.family_messages(
  id         bigint generated always as identity primary key,
  player     text not null check (length(btrim(player)) between 1 and 60),
  from_coach boolean not null default false,
  author     text not null default '' check (length(author) <= 120),
  body       text not null check (length(btrim(body)) between 1 and 1000),
  created    timestamptz not null default now()
);
create index if not exists family_messages_player_created on tt_team_xx.family_messages(player, created);
alter table tt_team_xx.family_messages enable row level security;
drop policy if exists "messages read" on tt_team_xx.family_messages;
create policy "messages read" on tt_team_xx.family_messages for select to authenticated
  using (tt_team_xx.is_coach() or tt_team_xx.is_parent_of(player));
drop policy if exists "messages family write" on tt_team_xx.family_messages;
create policy "messages family write" on tt_team_xx.family_messages for insert to authenticated
  with check (not from_coach and author = '' and not tt_team_xx.is_coach() and tt_team_xx.is_parent_of(player));
drop policy if exists "messages coach write" on tt_team_xx.family_messages;
create policy "messages coach write" on tt_team_xx.family_messages for insert to authenticated
  with check (from_coach and tt_team_xx.is_coach() and author = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "messages coach delete" on tt_team_xx.family_messages;
create policy "messages coach delete" on tt_team_xx.family_messages for delete to authenticated using (tt_team_xx.is_coach());
revoke all on tt_team_xx.family_messages from anon, public, authenticated;
grant select, delete on tt_team_xx.family_messages to authenticated;
grant insert (player, from_coach, author, body) on tt_team_xx.family_messages to authenticated;

-- phones of the team's coaches (signed in by email), for a new message from a family
create or replace function tt_team_xx.msg_coach_targets()
returns table(endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = tt_team_xx as $$
  select distinct s.endpoint, s.p256dh, s.auth from tt_team_xx.push_subs s
  join auth.users u on u.id = s.uid
  where exists (select 1 from tt_team_xx.coaches c where c.email = lower(u.email));
$$;
revoke all on function tt_team_xx.msg_coach_targets() from public, anon, authenticated;

-- coaches can switch family messages off for their team (team_prefs 'msgs' = {"off": true})
alter table tt_team_xx.team_prefs drop constraint if exists team_prefs_k_check;
alter table tt_team_xx.team_prefs add constraint team_prefs_k_check check (k in ('certs', 'msgs'));
