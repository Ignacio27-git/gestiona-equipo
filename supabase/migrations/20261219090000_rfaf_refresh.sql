-- rfaf-refresh (ROADMAP 3.3, RR-1..RR-17): source_ref on players and matches, the admin-only write guard,
-- the read-only team_source_state RPC and the replaced import_team_from_source (part 2, below).
-- Additive only (D-27 expand). team_sources is untouched: no new grant or policy on it (RR-13).
--
-- source_ref is the plain normalized key of an RFAF item (p:<name> / m:<round>:<h|a>:<opponent>), nullable
-- and unique per team when present. It is set once and only by a club admin: coaches share the `authenticated`
-- role, so a column grant alone cannot exclude them and a trigger enforces it (D-25 invoker pattern kept).

alter table public.players
  add column source_ref text check (char_length(source_ref) between 1 and 200);
alter table public.matches
  add column source_ref text check (char_length(source_ref) between 1 and 200);

create unique index players_team_source_ref_idx on public.players (team_id, source_ref) where source_ref is not null;
create unique index matches_team_source_ref_idx on public.matches (team_id, source_ref) where source_ref is not null;

-- 42501 unless the caller is a club admin; a non-null value never changes (set-once).
create function app_private.guard_source_ref()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.source_ref is not null and not (select app_rls.is_club_admin()) then
      raise exception 'only a club admin can write source_ref' using errcode = '42501';
    end if;
  elsif new.source_ref is distinct from old.source_ref then
    if not (select app_rls.is_club_admin()) then
      raise exception 'only a club admin can write source_ref' using errcode = '42501';
    end if;
    if old.source_ref is not null then
      raise exception 'source_ref is set once' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function app_private.guard_source_ref() from public, anon, authenticated;

create trigger players_guard_source_ref
  before insert or update of source_ref on public.players
  for each row execute function app_private.guard_source_ref();
create trigger matches_guard_source_ref
  before insert or update of source_ref on public.matches
  for each row execute function app_private.guard_source_ref();

grant update (source_ref) on table public.players to authenticated;
grant update (source_ref) on table public.matches to authenticated;

-- Read-only current state of a team for the refresh plan (RR-2). Admin only; RLS still applies to every
-- statement. The order is for display only: the plan never relies on it to pick a candidate.
create function public.team_source_state(p_team_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not (select app_rls.is_club_admin()) then
    raise exception 'only a club admin can read the team state' using errcode = '42501';
  end if;
  if not exists (select 1 from public.teams t where t.id = p_team_id) then
    raise exception 'team not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'source_ref', p.source_ref,
        'archived', p.archived_at is not null
      ) order by p.sort_order, p.id)
      from public.players p where p.team_id = p_team_id
    ), '[]'::jsonb),
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'opponent', m.opponent,
        'match_date', m.match_date,
        'is_home', m.is_home,
        'round', m.round,
        'source_ref', m.source_ref,
        'archived', m.archived_at is not null,
        'has_events', exists (select 1 from public.match_events e where e.match_id = m.id)
      ) order by m.match_date, m.id)
      from public.matches m where m.team_id = p_team_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.team_source_state(uuid) from public, anon;
grant execute on function public.team_source_state(uuid) to authenticated;
