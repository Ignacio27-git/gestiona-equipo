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

-- RPCs ----------------------------------------------------------------------------------------
-- Security invoker with an empty search_path: RLS and column grants still apply to every statement,
-- and each function is one transaction, so a failure leaves nothing half-written.
-- Errors: 22023 unknown-kit, P0002 not-found, 23514 last-active-kit.

create function public.create_team(p_name text, p_format jsonb, p_kit_name text)
returns public.teams
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created public.teams;
begin
  insert into public.teams (name, format) values (p_name, p_format) returning * into created;
  insert into public.kits (team_id, name) values (created.id, p_kit_name);
  return created;
end;
$$;

-- Inserts (p_id null) or updates a player and replaces the numbers of the team's ACTIVE kits with p_numbers
-- ({"<kitId>": number}). Numbers of archived kits are kept. Kits must be active and belong to the team.
create function public.save_player(p_team_id uuid, p_id uuid, p_name text, p_position text, p_numbers jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_player_id uuid := p_id;
  entry record;
begin
  for entry in select key, value from pg_catalog.jsonb_each_text(coalesce(p_numbers, '{}'::jsonb)) loop
    if not exists (
      select 1 from public.kits k
      where k.id = entry.key::uuid and k.team_id = p_team_id and k.archived_at is null
    ) then
      raise exception 'unknown-kit' using errcode = '22023';
    end if;
  end loop;

  if v_player_id is null then
    insert into public.players (team_id, name, position, sort_order)
    values (
      p_team_id, p_name, p_position,
      (select coalesce(max(p.sort_order) + 1, 0) from public.players p where p.team_id = p_team_id)
    )
    returning id into v_player_id;
  else
    update public.players set name = p_name, position = p_position
    where id = v_player_id and team_id = p_team_id;
    if not found then
      raise exception 'not-found' using errcode = 'P0002';
    end if;
  end if;

  delete from public.player_kit_numbers n
  using public.kits k
  where n.player_id = v_player_id and n.team_id = p_team_id
    and k.id = n.kit_id and k.archived_at is null
    and not (coalesce(p_numbers, '{}'::jsonb) ? n.kit_id::text);

  for entry in select key, value from pg_catalog.jsonb_each_text(coalesce(p_numbers, '{}'::jsonb)) loop
    insert into public.player_kit_numbers (team_id, player_id, kit_id, number)
    values (p_team_id, v_player_id, entry.key::uuid, entry.value::smallint)
    on conflict (player_id, kit_id) do update set number = excluded.number;
  end loop;

  return v_player_id;
end;
$$;

-- Rewrites sort_order to 0..n-1 following p_ids; every id must be a player of the team.
create function public.reorder_players(p_team_id uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  matched integer;
begin
  update public.players p set sort_order = o.ord - 1
  from unnest(p_ids) with ordinality as o(id, ord)
  where p.id = o.id and p.team_id = p_team_id;
  get diagnostics matched = row_count;
  if matched <> coalesce(cardinality(p_ids), 0) then
    raise exception 'not-found' using errcode = 'P0002';
  end if;
end;
$$;

-- Archives a kit unless it is the team's last active kit.
create function public.archive_kit(p_team_id uuid, p_kit_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Locks the team's active kits so two concurrent archives cannot both pass the check.
  perform 1 from public.kits k where k.team_id = p_team_id and k.archived_at is null for update;
  if not exists (select 1 from public.kits k where k.id = p_kit_id and k.team_id = p_team_id) then
    raise exception 'not-found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.kits k where k.team_id = p_team_id and k.archived_at is null and k.id <> p_kit_id
  ) then
    raise exception 'last-active-kit' using errcode = '23514';
  end if;
  update public.kits set archived_at = now() where id = p_kit_id and team_id = p_team_id and archived_at is null;
end;
$$;

revoke all on function public.create_team(text, jsonb, text) from public, anon;
revoke all on function public.save_player(uuid, uuid, text, text, jsonb) from public, anon;
revoke all on function public.reorder_players(uuid, uuid[]) from public, anon;
revoke all on function public.archive_kit(uuid, uuid) from public, anon;
grant execute on function public.create_team(text, jsonb, text) to authenticated;
grant execute on function public.save_player(uuid, uuid, text, text, jsonb) to authenticated;
grant execute on function public.reorder_players(uuid, uuid[]) to authenticated;
grant execute on function public.archive_kit(uuid, uuid) to authenticated;
