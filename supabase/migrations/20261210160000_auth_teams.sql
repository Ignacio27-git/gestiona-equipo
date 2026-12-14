-- auth-teams (ROADMAP 1.5): teams, memberships, profiles and the club admin flag, with RLS.
-- Additive only (D-27 expand). Every public table enables RLS in this same file (D-25).
--
-- RLS helper functions live in their own schema, app_rls, never in app_private: app_private stays
-- ungranted to every API role (D-25), while app_rls only holds three definer helpers that
-- `authenticated` may execute. Neither schema is listed in [api] schemas.

create schema if not exists app_rls;

revoke all on schema app_rls from public, anon;
grant usage on schema app_rls to authenticated;

-- Tables ------------------------------------------------------------------------------------

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  format jsonb not null check (jsonb_typeof(format) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger teams_set_updated_at
  before update on public.teams
  for each row execute function app_private.set_updated_at();

-- Deleting a team is restricted while memberships exist; deleting an auth user cascades.
create table public.memberships (
  team_id uuid not null references public.teams (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'coach' check (role in ('coach')),
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create index memberships_user_id_idx on public.memberships (user_id);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function app_private.set_updated_at();

-- The admin flag. Writable only by privileged SQL (documented bootstrap); unreachable via the API.
create table app_private.club_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

revoke all on table app_private.club_admins from public, anon, authenticated;

alter table public.teams enable row level security;
alter table public.memberships enable row level security;
alter table public.profiles enable row level security;
alter table app_private.club_admins enable row level security;

-- Least privilege: no anon access at all, and only the verbs each policy below can use.
revoke all on table public.teams, public.memberships, public.profiles from public, anon, authenticated;
grant select, insert, update on table public.teams to authenticated;
grant select, insert, delete on table public.memberships to authenticated;
grant select on table public.profiles to authenticated;

-- Helpers -----------------------------------------------------------------------------------
-- All definer functions use an empty search_path and schema-qualified references. They run as the
-- table owner, so reading memberships inside them does not re-enter RLS (no policy recursion).

-- A deactivated (banned) account is denied even while its access token is still valid.
create function app_private.is_active(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = uid
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
  );
$$;

create function app_rls.is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_active(auth.uid());
$$;

create function app_rls.is_club_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_active(auth.uid())
    and exists (select 1 from app_private.club_admins a where a.user_id = auth.uid());
$$;

create function app_rls.is_team_member(target_team uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_active(auth.uid())
    and exists (
      select 1
      from public.memberships m
      where m.team_id = target_team and m.user_id = auth.uid()
    );
$$;

revoke all on function app_private.is_active(uuid) from public, anon, authenticated;
revoke all on function app_rls.is_active() from public, anon, authenticated;
revoke all on function app_rls.is_club_admin() from public, anon, authenticated;
revoke all on function app_rls.is_team_member(uuid) from public, anon, authenticated;
grant execute on function app_rls.is_active() to authenticated;
grant execute on function app_rls.is_club_admin() to authenticated;
grant execute on function app_rls.is_team_member(uuid) to authenticated;

-- Security invoker wrapper so server code can ask "am I an admin?" through the caller's own JWT.
-- It returns only the caller's own flag.
create function public.is_club_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select app_rls.is_club_admin();
$$;

revoke all on function public.is_club_admin() from public, anon;
grant execute on function public.is_club_admin() to authenticated;

-- Profile creation is atomic with the account (also covers the bootstrap admin).
create function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_name text;
begin
  chosen_name := pg_catalog.btrim(
    pg_catalog.left(
      pg_catalog.btrim(
        coalesce(
          nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'display_name'), ''),
          pg_catalog.split_part(coalesce(new.email, ''), '@', 1)
        )
      ),
      60
    )
  );
  insert into public.profiles (user_id, display_name)
  values (new.id, coalesce(nullif(chosen_name, ''), 'User'));
  return new;
end;
$$;

revoke all on function app_private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- Policies ----------------------------------------------------------------------------------
-- No policy queries the table it protects: membership checks go through the definer helpers.
-- Helper calls that do not depend on the row are wrapped in (select ...) so they run once.

create policy teams_select on public.teams
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(id));

create policy teams_insert on public.teams
  for insert to authenticated
  with check ((select app_rls.is_club_admin()));

create policy teams_update on public.teams
  for update to authenticated
  using ((select app_rls.is_club_admin()))
  with check ((select app_rls.is_club_admin()));

create policy memberships_select on public.memberships
  for select to authenticated
  using (
    (select app_rls.is_club_admin())
    or (user_id = (select auth.uid()) and (select app_rls.is_active()))
  );

create policy memberships_insert on public.memberships
  for insert to authenticated
  with check ((select app_rls.is_club_admin()));

create policy memberships_delete on public.memberships
  for delete to authenticated
  using ((select app_rls.is_club_admin()));

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    (select app_rls.is_club_admin())
    or (user_id = (select auth.uid()) and (select app_rls.is_active()))
  );
