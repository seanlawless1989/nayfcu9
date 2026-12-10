-- Added 2026-12-01: a coach's sign-in carries over too when moving from the website to the app (see 50_app_handover.sql).
-- On "Get the app", a signed-in coach's handover remembers who they are (coach_uid). Inside the app, the app-handover edge
-- function (supabase/functions/app-handover) swaps the token for a one-time sign-in made with Supabase's own admin tools,
-- so the app gets a sign-in of its own (the website stays signed in) without an email code.
-- Safety: a coach handover works once and only for 30 minutes, only for an email still on this team's coaches list,
-- and only the edge function (service role) can turn a token into a sign-in.
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 51_app_handover_coach.sql).

alter table public.app_handover add column if not exists coach_uid uuid;

create or replace function public.app_handover_make(p_endpoint text default null, p_prefs jsonb default null) returns text
language plpgsql volatile security definer set search_path = public as $$
declare t text := encode(extensions.gen_random_bytes(12), 'hex'); u uuid := auth.uid(); c uuid; e text;
begin
  delete from public.app_handover where created < now() - interval '3 days';
  -- a little protection from one phone or script filling the table
  if (select count(*) from public.app_handover where created > now() - interval '1 hour') >= 300 then return null; end if;
  if u is not null and public.is_coach() then c := u; u := null;                       -- a coach: carried over by the edge function
  elsif u is not null and not exists (select 1 from public.parent_links where uid = u) then u := null; end if;
  if p_endpoint is not null then select endpoint into e from public.push_subs where endpoint = p_endpoint; end if;
  insert into public.app_handover(token, uid, endpoint, prefs, coach_uid)
  values (t, u, e, case when jsonb_typeof(p_prefs) = 'object' then p_prefs end, c);
  return t;
end $$;
revoke execute on function public.app_handover_make(text, jsonb) from public;
grant execute on function public.app_handover_make(text, jsonb) to anon, authenticated;

-- Called from inside the app. Returns null for an unknown or used token, {"coach": true} (nothing used up) while a coach
-- sign-in waits to be carried over by the edge function, {"signin": true} (nothing used up) when the handover carries a
-- family sign-in but the app isn't signed in yet, otherwise what carried over.
create or replace function public.app_handover_take(p_token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare h public.app_handover; kids text[]; moved boolean := false;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return null; end if;
  select * into h from public.app_handover where token = p_token and created > now() - interval '3 days';
  if h.token is null then return null; end if;
  if h.coach_uid is not null then
    if h.created > now() - interval '30 minutes' and auth.uid() is distinct from h.coach_uid then return json_build_object('coach', true); end if;
    update public.app_handover set coach_uid = null where token = p_token;   -- run out: carry on without the coach sign-in
  end if;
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
  return json_build_object('kids', coalesce(kids, '{}'), 'alerts', moved, 'prefs', h.prefs, 'coach', false);
end $$;
revoke execute on function public.app_handover_take(text) from public;
grant execute on function public.app_handover_take(text) to anon, authenticated;

-- For the app-handover edge function only: uses up a coach handover and returns the coach's email,
-- or null when it's unknown, used, over 30 minutes old, or the email is no longer on the coaches list.
create or replace function public.app_handover_coach(p_token text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare c uuid; e text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return null; end if;
  select coach_uid into c from public.app_handover
  where token = p_token and coach_uid is not null and created > now() - interval '30 minutes' for update;
  if c is null then return null; end if;
  update public.app_handover set coach_uid = null where token = p_token;
  if c is null then return null; end if;
  select lower(u.email) into e from auth.users u where u.id = c;
  if e is null or not exists (select 1 from public.coaches k where lower(k.email) = e) then return null; end if;
  return e;
end $$;
revoke execute on function public.app_handover_coach(text) from public, anon, authenticated;
grant execute on function public.app_handover_coach(text) to service_role;
