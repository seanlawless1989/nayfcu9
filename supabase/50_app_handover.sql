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

create table if not exists public.app_handover(
  token    text primary key,
  uid      uuid,                     -- the website's sign-in (a family code phone), if any
  endpoint text,                     -- the website's alert address on this phone, if alerts were on
  prefs    jsonb,                    -- which alerts were picked
  created  timestamptz not null default now()
);
alter table public.app_handover enable row level security;   -- no policies: only the functions below touch it
revoke all on public.app_handover from anon, authenticated;

create or replace function public.app_handover_make(p_endpoint text default null, p_prefs jsonb default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare t text := encode(extensions.gen_random_bytes(12), 'hex'); u uuid := auth.uid(); e text;
begin
  delete from public.app_handover where created < now() - interval '3 days';
  -- a little protection from one phone or script filling the table
  if (select count(*) from public.app_handover where created > now() - interval '1 hour') >= 300 then return null; end if;
  -- only a family code phone's sign-in carries over, never a coach's
  if u is not null and (public.is_coach() or not exists (select 1 from public.parent_links where uid = u)) then u := null; end if;
  if p_endpoint is not null then select endpoint into e from public.push_subs where endpoint = p_endpoint; end if;
  insert into public.app_handover(token, uid, endpoint, prefs)
  values (t, u, e, case when jsonb_typeof(p_prefs) = 'object' then p_prefs end);
  return t;
end $$;
revoke execute on function public.app_handover_make(text, jsonb) from public;
grant execute on function public.app_handover_make(text, jsonb) to anon, authenticated;

-- Called from inside the app. Returns null for an unknown or used token, {"signin": true} (nothing used up) when the
-- handover carries a family sign-in but the app isn't signed in yet, otherwise what carried over.
create or replace function public.app_handover_take(p_token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare h public.app_handover; kids text[]; moved boolean := false;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return null; end if;
  select * into h from public.app_handover where token = p_token and created > now() - interval '3 days';
  if h.token is null then return null; end if;
  if h.uid is not null and auth.uid() is null then return json_build_object('signin', true); end if;
  delete from public.app_handover where token = p_token;
  if h.uid is not null and not public.is_coach() and auth.uid() <> h.uid then
    insert into public.parent_links(uid, player_id)
      select auth.uid(), l.player_id from public.parent_links l join public.players p on p.id = l.player_id
      where l.uid = h.uid and p.current
    on conflict do nothing;
  end if;
  if h.uid is not null then
    select array_agg(p.name order by p.name) into kids from public.parent_links l join public.players p on p.id = l.player_id
    where l.uid = auth.uid();
  end if;
  if h.endpoint is not null then
    delete from public.push_subs where endpoint = h.endpoint;
    moved := found;
  end if;
  return json_build_object('kids', coalesce(kids, '{}'), 'alerts', moved, 'prefs', h.prefs);
end $$;
revoke execute on function public.app_handover_take(text) from public;
grant execute on function public.app_handover_take(text) to anon, authenticated;
