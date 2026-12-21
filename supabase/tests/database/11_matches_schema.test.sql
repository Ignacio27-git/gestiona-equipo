-- match-calendar (ROADMAP 1.7): the matches table keeps RLS on, enforces its checks, never links a kit of
-- another team, exposes no DELETE and limits UPDATE to the editable columns.
begin;
select plan(26);

insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":7}');
insert into public.kits (id, team_id, name) values
  ('c1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Home'),
  ('c2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Home');

select has_table('public', 'matches', 'matches table exists');
select columns_are('public', 'matches', array[
  'id', 'team_id', 'opponent', 'is_home', 'kit_id', 'match_date', 'kickoff_at', 'round', 'competition',
  'format', 'archived_at', 'created_at', 'updated_at', 'source_ref',
  'recording_device_id', 'recording_user_id', 'recording_epoch', 'recording_claimed_at', 'recording_synced_at'], 'matches has exactly the designed columns');
select is((select relrowsecurity from pg_class where oid = 'public.matches'::regclass), true, 'RLS is on for matches');
select has_index('public', 'matches', 'matches_team_active_date_idx', 'the active-calendar partial index exists');

select lives_ok(
  $$insert into public.matches (id, team_id, opponent, is_home, match_date, kickoff_at, round, competition, format, kit_id) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Betis', true, '2026-12-20',
     '2026-12-20 15:00:00+00', 7, 'Liga', '{"playersOnField":7}', 'c1000000-0000-4000-8000-000000000001')$$,
  'a fully specified timed match is accepted');
select lives_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Betis', false, '2026-12-20', '{"playersOnField":7}')$$,
  'a date-only match without kit, round or competition is accepted; duplicates are allowed');

select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '   ', true, '2026-12-20', '{}')$$,
  '23514', null, 'a blank opponent is rejected');
select throws_ok(
  format($$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', %L, true, '2026-12-20', '{}')$$, repeat('x', 61)),
  '23514', null, 'an opponent over 60 characters is rejected');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, round) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '{}', 0)$$,
  '23514', null, 'round 0 is rejected');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, round) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '{}', 100)$$,
  '23514', null, 'round 100 is rejected');
select lives_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, round) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '{}', 99)$$,
  'round 99 is accepted');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, competition) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '{}', '  ')$$,
  '23514', null, 'a blank competition is rejected');
select throws_ok(
  format($$insert into public.matches (team_id, opponent, is_home, match_date, format, competition) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '{}', %L)$$, repeat('x', 61)),
  '23514', null, 'a competition over 60 characters is rejected');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '[1]')$$,
  '23514', null, 'a format that is not a json object is rejected');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, kickoff_at, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-21', '2026-12-20 15:00:00+00', '{}')$$,
  '23514', null, 'a kickoff on another Madrid day than match_date is rejected');
select lives_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, kickoff_at, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-21', '2026-12-20 23:30:00+00', '{}')$$,
  '23:30Z in winter is 00:30 the next day in Madrid: the Madrid date is what must match');
select lives_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, kickoff_at, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-07-20', '2026-07-19 22:30:00+00', '{}')$$,
  '22:30Z in summer is 00:30 the next day in Madrid');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, kit_id) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '{}', 'c2000000-0000-4000-8000-000000000002')$$,
  '23503', null, 'a match cannot reference a kit of another team');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('99999999-9999-9999-9999-999999999999', 'X', true, '2026-12-20', '{}')$$,
  '23503', null, 'a match needs an existing team');

-- updated_at trigger
update public.matches set updated_at = '2000-01-01' where id = 'e1000000-0000-4000-8000-000000000001';
update public.matches set opponent = 'Sevilla' where id = 'e1000000-0000-4000-8000-000000000001';
select isnt((select updated_at from public.matches where id = 'e1000000-0000-4000-8000-000000000001'), '2000-01-01'::timestamptz,
  'updated_at is refreshed by the trigger');

-- privileges: nothing for anon, no DELETE for anyone, UPDATE only on the editable columns
select ok(not has_table_privilege('authenticated', 'public.matches', 'DELETE'), 'authenticated has no DELETE privilege');
select ok(not has_table_privilege('anon', 'public.matches', 'SELECT'), 'anon has no SELECT privilege');
select ok(has_table_privilege('authenticated', 'public.matches', 'SELECT') and has_table_privilege('authenticated', 'public.matches', 'INSERT'),
  'authenticated can select and insert');
select ok(has_column_privilege('authenticated', 'public.matches', 'opponent', 'UPDATE')
  and has_column_privilege('authenticated', 'public.matches', 'archived_at', 'UPDATE'), 'editable columns are updatable');
select ok(not has_column_privilege('authenticated', 'public.matches', 'team_id', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.matches', 'id', 'UPDATE'), 'team_id and id are not updatable');
select ok(not has_column_privilege('authenticated', 'public.matches', 'created_at', 'UPDATE'), 'created_at is not updatable');

select * from finish();
rollback;
