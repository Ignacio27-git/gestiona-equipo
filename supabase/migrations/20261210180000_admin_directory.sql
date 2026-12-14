-- auth-teams (ROADMAP 1.5, slice 3): lets a club admin learn who the other admins are.
-- The admin screens use it to refuse password resets and deactivation of admin accounts.
-- Additive only (D-27 expand). The helper lives in app_rls like the others; app_private stays ungranted.

create function app_rls.club_admin_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id
  from app_private.club_admins a
  where app_rls.is_club_admin();
$$;

revoke all on function app_rls.club_admin_ids() from public, anon, authenticated;
grant execute on function app_rls.club_admin_ids() to authenticated;

-- Security invoker wrapper for server code. An active admin gets every admin id; anyone else gets nothing.
create function public.club_admin_ids()
returns setof uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select app_rls.club_admin_ids();
$$;

revoke all on function public.club_admin_ids() from public, anon;
grant execute on function public.club_admin_ids() to authenticated;
