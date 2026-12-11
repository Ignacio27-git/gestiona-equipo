-- live-match (ROADMAP 1.8): match_events and match_guests keep RLS on, enforce their checks and composite team
-- keys, expose no UPDATE or DELETE grant, and match_events is immutable even for the table owner.
begin;
select plan(39);

insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":7}');
insert into public.matches (id, team_id, opponent, is_home, match_date, format) values
  ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Betis', true, '2026-12-20', '{"playersOnField":7}'),
  ('e2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Sevilla', true, '2026-12-20', '{"playersOnField":7}');

select has_table('public', 'match_events', 'match_events table exists');
select columns_are('public', 'match_events', array['match_id', 'team_id', 'event_id', 'sequence', 'at', 'event', 'recorded_at'],
  'match_events has exactly the designed columns');
select is((select relrowsecurity from pg_class where oid = 'public.match_events'::regclass), true, 'RLS is on for match_events');
select has_table('public', 'match_guests', 'match_guests table exists');
select columns_are('public', 'match_guests', array['id', 'team_id', 'match_id', 'name', 'shirt_number', 'created_at'],
  'match_guests has exactly the designed columns');
select is((select relrowsecurity from pg_class where oid = 'public.match_guests'::regclass), true, 'RLS is on for match_guests');

-- match_events ---------------------------------------------------------------------------------
select lives_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev1', 1, 1000, '{"id":"ev1","at":1000,"type":"period-started"}')$$,
  'a well-formed event is accepted');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev1', 2, 1000, '{"id":"ev1","at":1000,"type":"period-started"}')$$,
  '23505', null, 'the same event id twice in a match is rejected (primary key)');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev2', 1, 2000, '{"id":"ev2","at":2000,"type":"clock-paused"}')$$,
  '23505', null, 'the same sequence twice in a match is rejected');
select lives_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'ev1', 1, 1000, '{"id":"ev1","at":1000,"type":"period-started"}')$$,
  'the same event id and sequence are fine in another match');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev3', 3, 3000, '{"id":"other","at":3000,"type":"clock-paused"}')$$,
  '23514', null, 'an event whose json id differs from event_id is rejected');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '', 3, 3000, '{"id":"","at":3000,"type":"clock-paused"}')$$,
  '23514', null, 'an empty event id is rejected');
select throws_ok(
  format($$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', %L, 3, 3000, json_build_object('id', %L)::jsonb)$$, repeat('x', 65), repeat('x', 65)),
  '23514', null, 'an event id over 64 characters is rejected');
select lives_ok(
  format($$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', %L, 3, 3000, json_build_object('id', %L)::jsonb)$$, repeat('x', 64), repeat('x', 64)),
  'an event id of 64 characters is accepted');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev4', 0, 3000, '{"id":"ev4"}')$$,
  '23514', null, 'sequence 0 is rejected');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev4', 4, 3000, '[1]')$$,
  '23514', null, 'an event that is not a json object is rejected');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('e2000000-0000-4000-8000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev9', 9, 3000, '{"id":"ev9"}')$$,
  '23503', null, 'an event cannot name a match that belongs to another team');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
    ('99999999-9999-4999-8999-999999999999', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'ev9', 9, 3000, '{"id":"ev9"}')$$,
  '23503', null, 'an event needs an existing match');

-- privileges: append-only, nothing for anon
select ok(has_table_privilege('authenticated', 'public.match_events', 'SELECT') and has_table_privilege('authenticated', 'public.match_events', 'INSERT'),
  'authenticated can select and insert events');
select ok(not has_table_privilege('authenticated', 'public.match_events', 'UPDATE') and not has_any_column_privilege('authenticated', 'public.match_events', 'UPDATE'),
  'authenticated has no UPDATE privilege on events');
select ok(not has_table_privilege('authenticated', 'public.match_events', 'DELETE'), 'authenticated has no DELETE privilege on events');
select ok(not has_table_privilege('anon', 'public.match_events', 'SELECT') and not has_table_privilege('anon', 'public.match_events', 'INSERT'),
  'anon has no privilege on events');

-- immutability holds even for the table owner (defence in depth, D-11)
select throws_ok($$update public.match_events set at = 5 where event_id = 'ev1'$$, '42501', null, 'the trigger rejects UPDATE of an event');
select throws_ok($$delete from public.match_events where event_id = 'ev1'$$, '42501', null, 'the trigger rejects a direct DELETE of an event');
select is((select count(*)::int from public.match_events where match_id = 'e1000000-0000-4000-8000-000000000001'), 2, 'rejected changes left the events untouched');

-- match_guests ---------------------------------------------------------------------------------
select lives_ok(
  $$insert into public.match_guests (id, team_id, match_id, name, shirt_number) values
    ('91000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'Pablo', 12)$$,
  'a guest with a shirt number is accepted');
select lives_ok(
  $$insert into public.match_guests (team_id, match_id, name) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'Sin dorsal')$$,
  'a guest without a shirt number is accepted');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', '   ')$$,
  '23514', null, 'a blank guest name is rejected');
select throws_ok(
  format($$insert into public.match_guests (team_id, match_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', %L)$$, repeat('x', 61)),
  '23514', null, 'a guest name over 60 characters is rejected');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name, shirt_number) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'X', 0)$$,
  '23514', null, 'shirt number 0 is rejected');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name, shirt_number) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'X', 100)$$,
  '23514', null, 'shirt number 100 is rejected');
select lives_ok(
  $$insert into public.match_guests (team_id, match_id, name, shirt_number) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'X', 99)$$,
  'shirt number 99 is accepted');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e2000000-0000-4000-8000-000000000002', 'X')$$,
  '23503', null, 'a guest cannot name a match that belongs to another team');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '99999999-9999-4999-8999-999999999999', 'X')$$,
  '23503', null, 'a guest needs an existing match');
select ok(has_table_privilege('authenticated', 'public.match_guests', 'SELECT') and has_table_privilege('authenticated', 'public.match_guests', 'INSERT'),
  'authenticated can select and insert guests');
select ok(not has_any_column_privilege('authenticated', 'public.match_guests', 'UPDATE') and not has_table_privilege('authenticated', 'public.match_guests', 'DELETE'),
  'authenticated has neither UPDATE nor DELETE on guests');
select ok(not has_table_privilege('anon', 'public.match_guests', 'SELECT') and not has_table_privilege('anon', 'public.match_guests', 'INSERT'),
  'anon has no privilege on guests');

-- deleting a team still cascades to its matches, events and guests (the trigger only blocks direct deletes)
select lives_ok($$delete from public.teams where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'$$, 'a team can be removed with its events and guests');
select is(
  (select count(*)::int from public.match_events where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1')
  + (select count(*)::int from public.match_guests where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  0, 'the cascade removed them');

select * from finish();
rollback;
