-- Added 2026-12-08: children's footballers (cartoon avatars) and their locker. Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 51_footballers.sql).
-- The site works before this is run: each footballer is then kept on the phone that made it.
-- WHO CAN SEE IT: the team's signed-in coaches, and a parent signed in with a family code for their own child only
-- (is_parent_of). Visitors (anon) have no rights on the table at all. It holds only choices (skin tone, hair, kit,
-- shirt number, items worn, weekly challenges done), never a photo.
create table if not exists public.player_avatar(
  player  text primary key check (length(btrim(player)) between 1 and 60),   -- first name, as in players.name
  look    jsonb not null default '{}'::jsonb check (pg_column_size(look) < 4000),
  updated timestamptz not null default now()
);
alter table public.player_avatar enable row level security;
drop policy if exists "coaches and own family read footballers" on public.player_avatar;
create policy "coaches and own family read footballers" on public.player_avatar for select to authenticated
  using (public.is_coach() or public.is_parent_of(player));
drop policy if exists "coaches and own family write footballers" on public.player_avatar;
create policy "coaches and own family write footballers" on public.player_avatar for all to authenticated
  using (public.is_coach() or public.is_parent_of(player)) with check (public.is_coach() or public.is_parent_of(player));
revoke all on public.player_avatar from anon, public;
grant select, insert, update, delete on public.player_avatar to authenticated;

-- training sessions a family's own children came to (ticked off by the coaches on the Training page), for the locker.
-- Coaches read training_attendance directly; a family only ever gets its own children's days.
create or replace function public.my_training_attendance() returns table(day date, player text)
language sql stable security definer set search_path = public as $$
  select a.day, a.player from public.training_attendance a where a.player in (select public.my_child_names());
$$;
revoke execute on function public.my_training_attendance() from public, anon;
grant execute on function public.my_training_attendance() to authenticated;
