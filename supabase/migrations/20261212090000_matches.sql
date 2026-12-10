-- match-calendar (ROADMAP 1.7): the matches of a team, with RLS by team.
-- Additive only (D-27 expand): no existing table changes. RLS is enabled in this same file (D-25).
-- Rollback = a compensating forward migration that drops public.matches (forward-only, D-25); never edit this file.
-- A match leaves the calendar by being archived (`archived_at`); rows are never hard-deleted (D-36 pattern).
--
-- Date model: `match_date` is the club-local (Europe/Madrid) day and is always present; `kickoff_at` is the exact
-- instant and is null while the time is still to be confirmed. The check ties both so they never disagree.
-- `format` is the frozen per-match snapshot (D-09 fields plus the substitution rules).

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  opponent text not null check (char_length(btrim(opponent)) between 1 and 60),
  is_home boolean not null,
  kit_id uuid,
  match_date date not null,
  kickoff_at timestamptz,
  round smallint check (round between 1 and 99),
  competition text check (competition is null or char_length(btrim(competition)) between 1 and 60),
  format jsonb not null check (jsonb_typeof(format) = 'object'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, id),
  -- Composite FK keeps the kit in the same team; kits are archived, never deleted, so the reference stays valid.
  foreign key (team_id, kit_id) references public.kits (team_id, id),
  check (kickoff_at is null or (kickoff_at at time zone 'Europe/Madrid')::date = match_date)
);

-- The active calendar of a team, ordered by day.
create index matches_team_active_date_idx on public.matches (team_id, match_date) where archived_at is null;

create trigger matches_set_updated_at
  before update on public.matches
  for each row execute function app_private.set_updated_at();

alter table public.matches enable row level security;

-- Least privilege: nothing for anon; grants and policies follow below.
revoke all on table public.matches from public, anon, authenticated;

-- Members read and write; matches are never deleted (archive only). Column-level UPDATE grants stop a row from
-- being moved to another team or re-keyed.
grant select, insert on table public.matches to authenticated;
grant update (opponent, is_home, kit_id, match_date, kickoff_at, round, competition, format, archived_at)
  on table public.matches to authenticated;

-- A club admin reaches every team; a coach only the teams they belong to (deactivated accounts fail the helper).
create policy matches_select on public.matches
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy matches_insert on public.matches
  for insert to authenticated
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy matches_update on public.matches
  for update to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id))
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
