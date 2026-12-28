-- Added 2026-11-30: tell app use apart from website use.
-- The iPhone/Android app shows the same team sites, so its visits were already counted in page_views and coach_views.
-- This adds an "app" share to both: the site passes p_app = true when it runs inside the app.
-- Counts only, as before; nothing about who.
-- Safe to re-run. Run it once on every team's database
-- (for a team in its own schema: tools/team_schema_sql.py <schema> --only 49_app_usage.sql).
-- Run it BEFORE the site change goes live: an older site keeps working (p_app is optional),
-- but a newer site calling an older database would have its counts refused.

alter table public.page_views add column if not exists app_views int not null default 0;
alter table public.page_views add column if not exists app_visitors int not null default 0;

drop function if exists public.log_view(boolean);
create or replace function public.log_view(p_new boolean, p_app boolean default false)
returns void language sql security definer set search_path = public as $$
  insert into page_views(day, views, visitors, app_views, app_visitors)
  values ((now() at time zone 'Europe/London')::date, 1, case when p_new then 1 else 0 end,
          case when p_app then 1 else 0 end, case when p_app and p_new then 1 else 0 end)
  on conflict (day) do update set views = page_views.views + 1,
    visitors = page_views.visitors + case when p_new then 1 else 0 end,
    app_views = page_views.app_views + case when p_app then 1 else 0 end,
    app_visitors = page_views.app_visitors + case when p_app and p_new then 1 else 0 end;
$$;
revoke execute on function public.log_view(boolean, boolean) from public;
grant execute on function public.log_view(boolean, boolean) to anon, authenticated;

alter table public.coach_views add column if not exists app_views int not null default 0;

drop function if exists public.log_coach_view(text);
create or replace function public.log_coach_view(p_area text, p_app boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_area is null or p_area !~ '^[a-z0-9_-]{1,24}$' or not public.is_coach() then return; end if;
  insert into public.coach_views as c (day, uid, area, app_views)
  values ((now() at time zone 'Europe/London')::date, auth.uid(), p_area, case when p_app then 1 else 0 end)
  on conflict (day, uid, area) do update set views = c.views + 1, last = now(),
    app_views = c.app_views + case when p_app then 1 else 0 end;
end $$;
revoke execute on function public.log_coach_view(text, boolean) from public, anon;
grant execute on function public.log_coach_view(text, boolean) to authenticated;
