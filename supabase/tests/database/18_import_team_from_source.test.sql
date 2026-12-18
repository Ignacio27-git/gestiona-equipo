-- import_team_from_source (ROADMAP 3.2, RI-1/3/4/5/6/8/9/14): admin-only, insert-only, deduplicated and atomic
-- import of RFAF squad and fixtures. Security invoker, so RLS and grants still apply to the caller.
begin;
select plan(41);

insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}', null),
  ('33333333-3333-3333-3333-333333333333', 'adminx@example.test', '{"display_name":"Admin X"}', null);
insert into app_private.club_admins (user_id) values ('33333333-3333-3333-3333-333333333333');
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":9}');
insert into public.memberships (team_id, user_id) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111');

-- Existing manual data of Team 1: two active players, one archived one, and one match with its own format.
insert into public.players (team_id, name, sort_order, archived_at) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'José Pérez', 0, null),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Archivada Ñandú', 1, now()),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Luis Munoz', 2, null);
insert into public.matches (team_id, opponent, is_home, match_date, round, competition, format, archived_at) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Peña Rápida', true, '2027-01-10', 1, 'Liga', '{"playersOnField":11}', null),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Archived Rival', true, '2027-02-07', 5, null, '{"playersOnField":11}', now());

-- Hardening ----------------------------------------------------------------------------------
select ok(
  (select proconfig from pg_proc where oid = 'public.import_team_from_source(uuid, jsonb, jsonb)'::regprocedure) @> array['search_path=""'],
  'import_team_from_source pins an empty search_path');
select is(
  (select prosecdef from pg_proc where oid = 'public.import_team_from_source(uuid, jsonb, jsonb)'::regprocedure),
  false, 'import_team_from_source is security invoker');
select is(has_function_privilege('anon', 'public.import_team_from_source(uuid, jsonb, jsonb)', 'execute'), false, 'anon cannot execute the RPC');
select is(has_function_privilege('public', 'public.import_team_from_source(uuid, jsonb, jsonb)', 'execute'), false, 'public cannot execute the RPC');
select is(has_function_privilege('authenticated', 'public.import_team_from_source(uuid, jsonb, jsonb)', 'execute'), true, 'authenticated can execute the RPC');
select is(
  (select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname = 'import_team_from_source'),
  1, 'import_team_from_source is not overloaded');

-- adminX -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select set_config('test.run1', public.import_team_from_source(
  'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
  '[{"name":"JOSE  PEREZ","source_ref":"p:jose perez"},{"name":"Ana López","source_ref":"p:ana lopez"},{"name":"ana   lopez","source_ref":"p:ana lopez"},{"name":"LUIS MUÑOZ"},{"name":"ARCHIVADA NANDU","source_ref":"p:archivada nandu"},{"name":"Pedro","source_ref":"p:pedro"},{"name":"  pedro ","source_ref":"p:pedro"}]'::jsonb,
  '[{"opponent":"PENA  RAPIDA","is_home":true,"match_date":"2027-01-10","round":3,"source_ref":"m:3:h:pena rapida"},
    {"opponent":"Peña Rápida","is_home":false,"match_date":"2027-01-10","round":3,"source_ref":"m:3:a:pena rapida"},
    {"opponent":"Otro FC","is_home":true,"match_date":"2027-01-17","round":4,"source_ref":"m:4:h:otro fc"},
    {"opponent":"otro fc","is_home":true,"match_date":"2027-01-17","round":4,"source_ref":"m:4:h:otro fc"},
    {"opponent":"Sin ronda","is_home":true,"match_date":"2027-01-24","round":null},
    {"opponent":"archived  rival","is_home":true,"match_date":"2027-02-07","round":5,"source_ref":"m:5:h:archived rival"}]'::jsonb
)::text, true);

select is(
  current_setting('test.run1')::jsonb,
  '{"players_added":2,"players_linked":1,"players_skipped":4,"matches_added":3,"matches_linked":1,"matches_skipped":2}'::jsonb,
  'the first run reports what was added, linked (rows that matched by natural key) and skipped');
select is((select count(*)::int from public.players where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 5, 'only the two new players were inserted (archived ones count as existing)');
select results_eq(
  $$select name, sort_order, position from public.players where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' and sort_order > 2 order by sort_order$$,
  $$values ('Ana López'::text, 3, null::text), ('Pedro'::text, 4, null::text)$$,
  'new players are appended in payload order after the highest sort_order, keep their accents and have no position');
select results_eq(
  $$select name, sort_order from public.players where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' and sort_order <= 2 order by sort_order$$,
  $$values ('José Pérez'::text, 0), ('Archivada Ñandú'::text, 1), ('Luis Munoz'::text, 2)$$,
  'existing players keep their name and order');
select is((select count(*)::int from public.player_kit_numbers where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 0, 'no shirt numbers are created');
select is((select count(*)::int from public.matches where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 5, 'three matches were inserted next to the two existing ones');
select results_eq(
  $$select opponent, is_home, match_date::text, round::int from public.matches
     where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' and format = '{"playersOnField":7}' order by match_date, is_home$$,
  $$values ('Peña Rápida'::text, false, '2027-01-10'::text, 3), ('Otro FC'::text, true, '2027-01-17'::text, 4), ('Sin ronda'::text, true, '2027-01-24'::text, null::int)$$,
  'a different is_home is not a duplicate and the first of an in-payload duplicate wins');
select is(
  (select count(*)::int from public.matches
    where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' and format = '{"playersOnField":7}'
      and kit_id is null and competition is null and kickoff_at is null and archived_at is null),
  3, 'imported matches copy the team format and have no kit, competition or kickoff');
select results_eq(
  $$select competition, format::text, round::int from public.matches where opponent = 'Peña Rápida' and is_home = true$$,
  $$values ('Liga'::text, '{"playersOnField": 11}'::text, 1)$$,
  'a duplicate match is skipped and the existing row is unchanged');

-- Rows that matched by natural key were linked and nothing else changed on them (RI-3, P1).
select results_eq(
  $$select name, source_ref, sort_order, archived_at is null from public.players
     where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' and sort_order <= 2 order by sort_order$$,
  $$values ('José Pérez'::text, 'p:jose perez'::text, 0, true), ('Archivada Ñandú'::text, null::text, 1, false), ('Luis Munoz'::text, null::text, 2, true)$$,
  'the matching manual player is linked, the archived one and the null-ref match stay unlinked');
select results_eq(
  $$select competition, round::int, source_ref from public.matches where opponent = 'Peña Rápida' and is_home = true$$,
  $$values ('Liga'::text, 1, 'm:3:h:pena rapida'::text)$$,
  'the matching manual match is linked and keeps its round and competition');

-- A second run with the same payload inserts nothing (RI-4).
select is(
  public.import_team_from_source(
    'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
    '[{"name":"JOSE  PEREZ","source_ref":"p:jose perez"},{"name":"Ana López","source_ref":"p:ana lopez"},{"name":"ana   lopez","source_ref":"p:ana lopez"},{"name":"LUIS MUÑOZ"},{"name":"ARCHIVADA NANDU","source_ref":"p:archivada nandu"},{"name":"Pedro","source_ref":"p:pedro"},{"name":"  pedro ","source_ref":"p:pedro"}]'::jsonb,
    '[{"opponent":"PENA  RAPIDA","is_home":true,"match_date":"2027-01-10","round":3,"source_ref":"m:3:h:pena rapida"},
      {"opponent":"Peña Rápida","is_home":false,"match_date":"2027-01-10","round":3,"source_ref":"m:3:a:pena rapida"},
      {"opponent":"Otro FC","is_home":true,"match_date":"2027-01-17","round":4,"source_ref":"m:4:h:otro fc"},
      {"opponent":"otro fc","is_home":true,"match_date":"2027-01-17","round":4,"source_ref":"m:4:h:otro fc"},
      {"opponent":"Sin ronda","is_home":true,"match_date":"2027-01-24","round":null},
      {"opponent":"archived  rival","is_home":true,"match_date":"2027-02-07","round":5,"source_ref":"m:5:h:archived rival"}]'::jsonb),
  '{"players_added":0,"players_linked":0,"players_skipped":7,"matches_added":0,"matches_linked":0,"matches_skipped":6}'::jsonb,
  'a re-run inserts zero rows and skips every incoming row');
select is((select count(*)::int from public.players where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 5, 'a re-run leaves the players as they were');
select is((select count(*)::int from public.matches where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 5, 'a re-run leaves the matches as they were');

-- Empty arrays are valid and add nothing.
select is(
  public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '[]'::jsonb, '[]'::jsonb),
  '{"players_added":0,"players_linked":0,"players_skipped":0,"matches_added":0,"matches_linked":0,"matches_skipped":0}'::jsonb,
  'empty arrays import nothing');

-- Another team gets its own format and its own sort_order series (RI-5 S2 independence).
select is(
  public.import_team_from_source('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2',
    '[{"name":"Jose Perez","source_ref":"p:jose perez"}]'::jsonb,
    '[{"opponent":"Peña Rápida","is_home":true,"match_date":"2027-01-10","round":1,"source_ref":"m:1:h:pena rapida"}]'::jsonb),
  '{"players_added":1,"players_linked":0,"players_skipped":0,"matches_added":1,"matches_linked":0,"matches_skipped":0}'::jsonb,
  'the same names are not duplicates in another team');
select results_eq(
  $$select p.sort_order, m.format::text from public.players p, public.matches m
     where p.team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' and m.team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'$$,
  $$values (0, '{"playersOnField": 9}'::text)$$,
  'the first player of an empty team gets sort_order 0 and matches copy that team format');

-- Bounds and shape (22023) -------------------------------------------------------------------
select throws_ok($$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '{}'::jsonb, '[]'::jsonb)$$, '22023', null, 'players must be an array');
select throws_ok($$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '[]'::jsonb, '"x"'::jsonb)$$, '22023', null, 'matches must be an array');
select throws_ok($$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', null, '[]'::jsonb)$$, '22023', null, 'null players are rejected');
select throws_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', (select jsonb_agg(jsonb_build_object('name', 'P' || g)) from generate_series(1, 201) g), '[]'::jsonb)$$,
  '22023', null, 'more than 200 players are rejected');
select throws_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '[]'::jsonb,
    (select jsonb_agg(jsonb_build_object('opponent', 'O' || g, 'is_home', true, 'match_date', '2027-03-01')) from generate_series(1, 201) g))$$,
  '22023', null, 'more than 200 matches are rejected');
select lives_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', (select jsonb_agg(jsonb_build_object('name', 'Bulk' || g)) from generate_series(1, 200) g), '[]'::jsonb)$$,
  'exactly 200 players are accepted');
select throws_ok(
  $$select public.import_team_from_source('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3', '[]'::jsonb, '[]'::jsonb)$$,
  'P0002', null, 'an unknown team is not found');

-- Atomicity (RI-6): a failing match leaves no player behind.
select throws_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
      '[{"name":"Zed Atomic"}]'::jsonb,
      ('[{"opponent":"' || repeat('x', 61) || '","is_home":true,"match_date":"2027-04-04","round":1}]')::jsonb)$$,
  '23514', null, 'an over-long opponent is rejected by the table constraint');
select is((select count(*)::int from public.players where name = 'Zed Atomic'), 0, 'a failed match insert leaves no player of the run behind');
select throws_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1',
      '[{"name":"Zed Atomic"}]'::jsonb,
      '[{"opponent":"Round Out","is_home":true,"match_date":"2027-04-04","round":100}]'::jsonb)$$,
  '23514', null, 'a round outside 1..99 is rejected by the table constraint');
select is((select count(*)::int from public.players where name = 'Zed Atomic'), 0, 'a failed round leaves no player of the run behind');
select is((select count(*)::int from public.matches where opponent = 'Round Out'), 0, 'the rejected match is not stored');

-- team_sources stays immutable (RI-14).
select throws_ok($$update public.team_sources set team_url = 'https://www.rfaf.es/x'$$, '42501', null, 'adminX still cannot update a source');
select throws_ok($$delete from public.team_sources$$, '42501', null, 'adminX still cannot delete a source');
reset role;

-- coachA (member of Team 1) ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '[{"name":"Coach Import"}]'::jsonb,
      '[{"opponent":"Coach Rival","is_home":true,"match_date":"2027-05-05","round":1}]'::jsonb)$$,
  '42501', null, 'a coach member cannot import');
reset role;
select is((select count(*)::int from public.players where name = 'Coach Import'), 0, 'a denied coach import writes no player');
select is((select count(*)::int from public.matches where opponent = 'Coach Rival'), 0, 'a denied coach import writes no match');

-- anon ---------------------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '[]'::jsonb, '[]'::jsonb)$$,
  '42501', null, 'anon cannot call the RPC');
reset role;

select * from finish();
rollback;
