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

-- 42501 unless the caller is a club admin; a non-null value never changes (set-once). The admin check sits in
-- nested statements on purpose: a row without a source_ref change (every insert of other roles, such as the
-- service role that seeds data) must never reach it, because the executor checks EXECUTE on a function in the
-- same expression even when a short-circuit would skip the call.
create function app_private.guard_source_ref()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.source_ref is not null then
      if not (select app_rls.is_club_admin()) then
        raise exception 'only a club admin can write source_ref' using errcode = '42501';
      end if;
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

-- import_team_from_source, part 2 (RI-3, RI-15): the one RPC behind the 3.2 import AND the 3.3 refresh now applies
-- the shared per-row decision and also LINKS. Same signature, so `create or replace` keeps its grants (D-25).
-- Still security invoker, team-locked, atomic and admin-only; it never deletes, archives or updates any column
-- other than source_ref of an existing row.
--
-- Elements are processed in payload order against a working set that already holds the rows written earlier in
-- the same call. For one item, evaluated in this order (the TypeScript plan runs the same order):
--   ref non-null
--     1. any row (archived included) has this source_ref        -> skip
--     2. an ACTIVE natural-key row has a different non-null ref -> skip (conflict; beats linking, set-once)
--     3. exactly one ACTIVE unlinked natural-key row            -> link (set only source_ref)
--        two or more                                            -> skip (ambiguous)
--     4. any natural-key row is left (archived, ...)            -> skip silently
--     5. otherwise                                              -> insert with the ref
--   ref NULL (a match without a round): a natural-key row of any status -> skip; otherwise insert with a NULL ref.
--     It is never linked and never raises a conflict.
-- Natural key: player = normalized name; match = (match_date, normalized opponent, is_home). Normalization folds
-- case, accents (plus n-tilde and c-cedilla) and whitespace runs; the inline expression is repeated on purpose
-- (a helper function would need its own grants, D-25). The partial unique indexes on (team_id, source_ref) are the
-- last-resort guard: a violation (23505) aborts the whole call.

create or replace function public.import_team_from_source(p_team_id uuid, p_players jsonb, p_matches jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_max_rows constant integer := 200;
  v_format jsonb;
  v_next_order integer;
  v_players_added integer := 0;
  v_players_linked integer := 0;
  v_matches_added integer := 0;
  v_matches_linked integer := 0;
  r record;
  v_key text;
  v_conflicts integer;
  v_any integer;
  v_ids uuid[];
begin
  if not (select app_rls.is_club_admin()) then
    raise exception 'only a club admin can import a team' using errcode = '42501';
  end if;

  if jsonb_typeof(p_players) is distinct from 'array' or jsonb_typeof(p_matches) is distinct from 'array'
     or jsonb_array_length(p_players) > v_max_rows or jsonb_array_length(p_matches) > v_max_rows then
    raise exception 'players and matches must be arrays of at most % items', v_max_rows using errcode = '22023';
  end if;

  -- Serializes imports and refreshes of the same team; only an admin gets the row (teams_update policy). The
  -- format is read under the same lock, so the snapshot cannot drift while the matches are inserted.
  select t.format into v_format from public.teams t where t.id = p_team_id for update;
  if not found then
    raise exception 'team not found' using errcode = 'P0002';
  end if;

  select coalesce(max(p.sort_order), -1) + 1 into v_next_order from public.players p where p.team_id = p_team_id;

  for r in
    select t.name, t.source_ref
    from rows from (jsonb_to_recordset(p_players) as (name text, source_ref text)) with ordinality as t(name, source_ref, ord)
    order by t.ord
  loop
    v_key := lower(btrim(regexp_replace(
      translate(r.name, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
      '[[:space:] ]+', ' ', 'g')));

    if r.source_ref is not null and exists (
      select 1 from public.players p where p.team_id = p_team_id and p.source_ref = r.source_ref
    ) then
      continue;
    end if;

    select
      count(*) filter (where p.archived_at is null and p.source_ref is not null and p.source_ref <> r.source_ref),
      count(*),
      array_agg(p.id order by p.id) filter (where p.archived_at is null and p.source_ref is null)
    into v_conflicts, v_any, v_ids
    from public.players p
    cross join lateral (
      select lower(btrim(regexp_replace(
        translate(p.name, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
        '[[:space:] ]+', ' ', 'g'))) as key
    ) pk
    where p.team_id = p_team_id and pk.key = v_key;

    if r.source_ref is not null then
      if v_conflicts > 0 then
        continue;
      end if;
      if coalesce(cardinality(v_ids), 0) = 1 then
        update public.players set source_ref = r.source_ref where id = v_ids[1] and source_ref is null;
        if found then
          v_players_linked := v_players_linked + 1;
        end if;
        continue;
      end if;
      if coalesce(cardinality(v_ids), 0) >= 2 then
        continue;
      end if;
    end if;

    if v_any > 0 then
      continue;
    end if;

    insert into public.players (team_id, name, sort_order, source_ref)
    values (p_team_id, r.name, v_next_order, r.source_ref);
    v_next_order := v_next_order + 1;
    v_players_added := v_players_added + 1;
  end loop;

  for r in
    select t.opponent, t.is_home, t.match_date, t.round, t.source_ref
    from rows from (
      jsonb_to_recordset(p_matches) as (opponent text, is_home boolean, match_date date, round smallint, source_ref text)
    ) with ordinality as t(opponent, is_home, match_date, round, source_ref, ord)
    order by t.ord
  loop
    v_key := lower(btrim(regexp_replace(
      translate(r.opponent, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
      '[[:space:] ]+', ' ', 'g')));

    if r.source_ref is not null and exists (
      select 1 from public.matches m where m.team_id = p_team_id and m.source_ref = r.source_ref
    ) then
      continue;
    end if;

    select
      count(*) filter (where m.archived_at is null and m.source_ref is not null and m.source_ref <> r.source_ref),
      count(*),
      array_agg(m.id order by m.id) filter (where m.archived_at is null and m.source_ref is null)
    into v_conflicts, v_any, v_ids
    from public.matches m
    cross join lateral (
      select lower(btrim(regexp_replace(
        translate(m.opponent, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
        '[[:space:] ]+', ' ', 'g'))) as key
    ) mk
    where m.team_id = p_team_id and m.match_date = r.match_date and m.is_home = r.is_home and mk.key = v_key;

    if r.source_ref is not null then
      if v_conflicts > 0 then
        continue;
      end if;
      if coalesce(cardinality(v_ids), 0) = 1 then
        update public.matches set source_ref = r.source_ref where id = v_ids[1] and source_ref is null;
        if found then
          v_matches_linked := v_matches_linked + 1;
        end if;
        continue;
      end if;
      if coalesce(cardinality(v_ids), 0) >= 2 then
        continue;
      end if;
    end if;

    if v_any > 0 then
      continue;
    end if;

    insert into public.matches (team_id, opponent, is_home, match_date, round, format, source_ref)
    values (p_team_id, r.opponent, r.is_home, r.match_date, r.round, v_format, r.source_ref);
    v_matches_added := v_matches_added + 1;
  end loop;

  return jsonb_build_object(
    'players_added', v_players_added,
    'players_linked', v_players_linked,
    'players_skipped', jsonb_array_length(p_players) - v_players_added - v_players_linked,
    'matches_added', v_matches_added,
    'matches_linked', v_matches_linked,
    'matches_skipped', jsonb_array_length(p_matches) - v_matches_added - v_matches_linked
  );
end;
$$;
