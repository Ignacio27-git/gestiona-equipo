-- team-sources (ROADMAP 3.1, RTO-9): the two RFAF links of a team, stored as opaque text.
-- Additive only (D-27 expand). RLS and grants live in this same file (D-25/D-27).
-- Least privilege: club admins can read and insert. UPDATE and DELETE are granted to nobody in
-- this step; the step that edits links adds the grant, the policy and their test.

create table public.team_sources (
  team_id uuid primary key references public.teams (id) on delete cascade,
  calendar_url text not null check (char_length(calendar_url) between 1 and 2048),
  team_url text not null check (char_length(team_url) between 1 and 2048),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger team_sources_set_updated_at
  before update on public.team_sources
  for each row execute function app_private.set_updated_at();

alter table public.team_sources enable row level security;

revoke all on table public.team_sources from public, anon, authenticated;
grant select, insert on table public.team_sources to authenticated;

create policy team_sources_select_admin on public.team_sources
  for select to authenticated
  using ((select app_rls.is_club_admin()));
create policy team_sources_insert_admin on public.team_sources
  for insert to authenticated
  with check ((select app_rls.is_club_admin()));

-- Creates a team, its first kit and its source links in one transaction. Security invoker with an
-- empty search_path: RLS and grants of every statement still apply to the caller. create_team is
-- reused as is (never overloaded).
create function public.create_team_with_source(
  p_name text,
  p_format jsonb,
  p_kit_name text,
  p_calendar_url text,
  p_team_url text
)
returns public.teams
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created public.teams;
begin
  created := public.create_team(p_name, p_format, p_kit_name);
  insert into public.team_sources (team_id, calendar_url, team_url)
  values (created.id, p_calendar_url, p_team_url);
  return created;
end;
$$;

revoke all on function public.create_team_with_source(text, jsonb, text, text, text) from public, anon;
grant execute on function public.create_team_with_source(text, jsonb, text, text, text) to authenticated;
