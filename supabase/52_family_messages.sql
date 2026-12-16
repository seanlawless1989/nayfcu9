-- Messages between a family and the team's coaches (15 Dec 2026). Safe to re-run.
-- One conversation per child. A phone signed in with that child's family code can read it and write as the family;
-- every coach of the team can read it and reply. Never one coach alone with one family: all the coaches see it all.
-- Nobody else can read it (not the public, not other families). Coaches can delete a message.
-- The notify function sends a push for a new message: {msg: <id>} (to the coaches, or to that family's phones).
create table if not exists public.family_messages(
  id         bigint generated always as identity primary key,
  player     text not null check (length(btrim(player)) between 1 and 60),
  from_coach boolean not null default false,
  author     text not null default '' check (length(author) <= 120),
  body       text not null check (length(btrim(body)) between 1 and 1000),
  created    timestamptz not null default now()
);
create index if not exists family_messages_player_created on public.family_messages(player, created);
alter table public.family_messages enable row level security;
drop policy if exists "messages read" on public.family_messages;
create policy "messages read" on public.family_messages for select to authenticated
  using (public.is_coach() or public.is_parent_of(player));
drop policy if exists "messages family write" on public.family_messages;
create policy "messages family write" on public.family_messages for insert to authenticated
  with check (not from_coach and author = '' and not public.is_coach() and public.is_parent_of(player));
drop policy if exists "messages coach write" on public.family_messages;
create policy "messages coach write" on public.family_messages for insert to authenticated
  with check (from_coach and public.is_coach() and author = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "messages coach delete" on public.family_messages;
create policy "messages coach delete" on public.family_messages for delete to authenticated using (public.is_coach());
revoke all on public.family_messages from anon, public, authenticated;
grant select, delete on public.family_messages to authenticated;
grant insert (player, from_coach, author, body) on public.family_messages to authenticated;

-- phones of the team's coaches (signed in by email), for a new message from a family
create or replace function public.msg_coach_targets()
returns table(endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select distinct s.endpoint, s.p256dh, s.auth from public.push_subs s
  join auth.users u on u.id = s.uid
  where exists (select 1 from public.coaches c where c.email = lower(u.email));
$$;
revoke all on function public.msg_coach_targets() from public, anon, authenticated;

-- coaches can switch family messages off for their team (team_prefs 'msgs' = {"off": true})
alter table public.team_prefs drop constraint if exists team_prefs_k_check;
alter table public.team_prefs add constraint team_prefs_k_check check (k in ('certs', 'msgs'));
