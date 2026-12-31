-- 31 Dec 2026: availability is Yes or No only (no more Maybe).
-- 1) Every saved Maybe becomes No (games, tournaments, events, training, coaches' own answers).
-- 2) A trigger turns any Maybe that still arrives (an old copy of the page on a phone) into No.
-- Runs on every team schema in the project; safe to run again.
create or replace function public.no_maybe() returns trigger language plpgsql as $$
begin
  if new.status = 'maybe' then new.status := 'no'; end if;
  return new;
end $$;

do $$
declare r record;
begin
  for r in select table_schema s, table_name t from information_schema.tables
           where table_name in ('availability','training_availability','coach_availability')
             and table_type = 'BASE TABLE'
  loop
    execute format('update %I.%I set status = ''no'' where status = ''maybe''', r.s, r.t);
    execute format('drop trigger if exists no_maybe on %I.%I', r.s, r.t);
    execute format('create trigger no_maybe before insert or update on %I.%I for each row execute function public.no_maybe()', r.s, r.t);
  end loop;
end $$;
