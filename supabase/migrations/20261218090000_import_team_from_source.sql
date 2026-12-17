-- import_team_from_source (ROADMAP 3.2, RI-1..RI-9): inserts the squad and fixtures read from the RFAF.
-- Additive only (D-27 expand). Insert-only: it never updates, archives or deletes a row, and it never touches
-- team_sources (no new grants or policies).
--
-- Security invoker with an empty search_path: RLS and column grants of every statement still apply to the
-- caller, and the function is one transaction, so any failure leaves nothing half-written. Errors:
-- 42501 not a club admin, 22023 malformed or oversized payload, P0002 unknown team, 23xxx table constraints.
--
-- Duplicates (RI-3): a player is a duplicate when its normalized name equals that of ANY player of the team
-- (archived ones included); a match when (match_date, normalized opponent, is_home) equals ANY match of the
-- team. Normalization folds case, accents (plus n-tilde and c-cedilla) and runs of whitespace. The inline
-- expression is repeated on purpose: a helper function would need its own grants (D-25). Inside one payload
-- the first row in page order wins.

create function public.import_team_from_source(p_team_id uuid, p_players jsonb, p_matches jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_max_rows constant integer := 200;
  v_format jsonb;
  v_first_order integer;
  v_players_added integer;
  v_matches_added integer;
begin
  if not (select app_rls.is_club_admin()) then
    raise exception 'only a club admin can import a team' using errcode = '42501';
  end if;

  if jsonb_typeof(p_players) is distinct from 'array' or jsonb_typeof(p_matches) is distinct from 'array'
     or jsonb_array_length(p_players) > v_max_rows or jsonb_array_length(p_matches) > v_max_rows then
    raise exception 'players and matches must be arrays of at most % items', v_max_rows using errcode = '22023';
  end if;

  -- Serializes imports of the same team; only an admin gets the row (teams_update policy). The format is
  -- read under the same lock, so the snapshot cannot drift while the matches are inserted.
  select t.format into v_format from public.teams t where t.id = p_team_id for update;
  if not found then
    raise exception 'team not found' using errcode = 'P0002';
  end if;

  select coalesce(max(p.sort_order), -1) + 1 into v_first_order from public.players p where p.team_id = p_team_id;

  with incoming as (
    select t.name, t.ord, k.key
    from rows from (jsonb_to_recordset(p_players) as (name text)) with ordinality as t(name, ord)
    cross join lateral (
      select lower(btrim(regexp_replace(
        translate(t.name, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
        '[[:space:] ]+', ' ', 'g'))) as key
    ) k
  ),
  fresh as (
    select distinct on (i.key) i.name, i.ord
    from incoming i
    where not exists (
      select 1 from public.players p
      cross join lateral (
        select lower(btrim(regexp_replace(
          translate(p.name, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
          '[[:space:] ]+', ' ', 'g'))) as key
      ) pk
      where p.team_id = p_team_id and pk.key = i.key
    )
    order by i.key, i.ord
  ),
  inserted as (
    insert into public.players (team_id, name, sort_order)
    select p_team_id, f.name, v_first_order + row_number() over (order by f.ord) - 1
    from fresh f
    returning 1
  )
  select count(*)::int into v_players_added from inserted;

  with incoming as (
    select t.opponent, t.is_home, t.match_date, t.round, t.ord, k.key
    from rows from (
      jsonb_to_recordset(p_matches) as (opponent text, is_home boolean, match_date date, round smallint)
    ) with ordinality as t(opponent, is_home, match_date, round, ord)
    cross join lateral (
      select lower(btrim(regexp_replace(
        translate(t.opponent, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
        '[[:space:] ]+', ' ', 'g'))) as key
    ) k
  ),
  fresh as (
    select distinct on (i.match_date, i.key, i.is_home) i.opponent, i.is_home, i.match_date, i.round, i.ord
    from incoming i
    where not exists (
      select 1 from public.matches m
      cross join lateral (
        select lower(btrim(regexp_replace(
          translate(m.opponent, 'ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç', 'AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc'),
          '[[:space:] ]+', ' ', 'g'))) as key
      ) mk
      where m.team_id = p_team_id and m.match_date = i.match_date and m.is_home = i.is_home and mk.key = i.key
    )
    order by i.match_date, i.key, i.is_home, i.ord
  ),
  inserted as (
    insert into public.matches (team_id, opponent, is_home, match_date, round, format)
    select p_team_id, f.opponent, f.is_home, f.match_date, f.round, v_format
    from fresh f
    order by f.ord
    returning 1
  )
  select count(*)::int into v_matches_added from inserted;

  return jsonb_build_object(
    'players_added', v_players_added,
    'players_skipped', jsonb_array_length(p_players) - v_players_added,
    'matches_added', v_matches_added,
    'matches_skipped', jsonb_array_length(p_matches) - v_matches_added
  );
end;
$$;

revoke all on function public.import_team_from_source(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.import_team_from_source(uuid, jsonb, jsonb) to authenticated;
