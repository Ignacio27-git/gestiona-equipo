-- team-management (ROADMAP 1.6): kits, players and per-kit shirt numbers, with RLS by team.
-- Additive only (D-27 expand): `teams` is untouched and legacy teams keep zero kits.
-- Every table enables RLS in this same file (D-25). Archive is `archived_at`; rows are never hard-deleted.

create table public.kits (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, id)
);

-- Active kit names are unique per team, case-insensitively; an archived name can be reused.
create unique index kits_team_active_name_idx on public.kits (team_id, lower(btrim(name))) where archived_at is null;

create trigger kits_set_updated_at
  before update on public.kits
  for each row execute function app_private.set_updated_at();

create table public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  position text check (position in ('GK', 'DEF', 'MID', 'FWD')),
  sort_order integer not null check (sort_order >= 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, id)
);

create index players_team_active_order_idx on public.players (team_id, sort_order) where archived_at is null;

create trigger players_set_updated_at
  before update on public.players
  for each row execute function app_private.set_updated_at();

-- One number per (player, kit); not unique across players (D-32). Composite FKs keep every row in one team.
create table public.player_kit_numbers (
  team_id uuid not null,
  player_id uuid not null,
  kit_id uuid not null,
  number smallint not null check (number between 1 and 99),
  primary key (player_id, kit_id),
  foreign key (team_id, player_id) references public.players (team_id, id) on delete cascade,
  foreign key (team_id, kit_id) references public.kits (team_id, id) on delete cascade
);

create index player_kit_numbers_team_kit_idx on public.player_kit_numbers (team_id, kit_id);

alter table public.kits enable row level security;
alter table public.players enable row level security;
alter table public.player_kit_numbers enable row level security;

-- Least privilege: nothing for anon; grants and policies follow below.
revoke all on table public.kits, public.players, public.player_kit_numbers from public, anon, authenticated;

-- Grants: members read and write; kits and players are never deleted (archive only), numbers can be cleared.
-- Column-level UPDATE grants stop a row from being moved to another team or re-keyed.
grant select, insert on table public.kits, public.players, public.player_kit_numbers to authenticated;
grant update (name, archived_at) on table public.kits to authenticated;
grant update (name, position, sort_order, archived_at) on table public.players to authenticated;
grant update (number) on table public.player_kit_numbers to authenticated;
grant delete on table public.player_kit_numbers to authenticated;

-- Policies: a club admin reaches every team; a coach only the teams they belong to (deactivated accounts fail the helper).
create policy kits_select on public.kits
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy kits_insert on public.kits
  for insert to authenticated
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy kits_update on public.kits
  for update to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id))
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));

create policy players_select on public.players
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy players_insert on public.players
  for insert to authenticated
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy players_update on public.players
  for update to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id))
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));

create policy player_kit_numbers_select on public.player_kit_numbers
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy player_kit_numbers_insert on public.player_kit_numbers
  for insert to authenticated
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy player_kit_numbers_update on public.player_kit_numbers
  for update to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id))
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy player_kit_numbers_delete on public.player_kit_numbers
  for delete to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
