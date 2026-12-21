-- live-match (ROADMAP 1.8): append_match_event runs as the caller (security invoker): it numbers events per match
-- in append order, replays an already stored event id without a second row, and reaches only visible matches.
begin;
select plan(22);

-- coachA: member of T1. coachB: member of T2. adminX: admin only. coachD: deactivated member of T1.
insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}', null),
  ('22222222-2222-2222-2222-222222222222', 'coachb@example.test', '{"display_name":"Coach B"}', null),
  ('33333333-3333-3333-3333-333333333333', 'adminx@example.test', '{"display_name":"Admin X"}', null),
  ('55555555-5555-5555-5555-555555555555', 'coachd@example.test', '{"display_name":"Coach D"}', now() + interval '100 years');
insert into app_private.club_admins (user_id) values ('33333333-3333-3333-3333-333333333333');
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":7}');
insert into public.memberships (team_id, user_id) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', '22222222-2222-2222-2222-222222222222'),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '55555555-5555-5555-5555-555555555555');
insert into public.matches (id, team_id, opponent, is_home, match_date, format) values
  ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Betis', true, '2026-12-20', '{"playersOnField":7}'),
  ('e2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Sevilla', true, '2026-12-20', '{"playersOnField":7}');

-- anon ---------------------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$select public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"x","at":1}'::jsonb)$$,
  '42501', null, 'anon cannot execute append_match_event');
reset role;

-- coachA -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is(
  public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"e1","at":1000,"type":"period-started"}'::jsonb),
  '{"sequence":1,"event":{"id":"e1","at":1000,"type":"period-started"}}'::jsonb,
  'the first event of a match gets sequence 1 and is echoed back');
select is(
  (public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"e2","at":2000,"type":"clock-paused"}'::jsonb))->>'sequence',
  '2', 'the next event gets sequence 2');
select is(
  public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"e1","at":1000,"type":"period-started"}'::jsonb),
  '{"sequence":1,"event":{"id":"e1","at":1000,"type":"period-started"}}'::jsonb,
  'replaying a stored event id returns the stored row');
select is((select count(*)::int from public.match_events where match_id = 'e1000000-0000-4000-8000-000000000001'), 2,
  'the replay created no second row');
select is(
  public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"e1","at":9999,"type":"clock-paused"}'::jsonb),
  '{"sequence":1,"event":{"id":"e1","at":1000,"type":"period-started"}}'::jsonb,
  'the same id with other content returns the stored original and changes nothing');
select is(
  (public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"e3","at":3000,"type":"clock-resumed"}'::jsonb))->>'sequence',
  '3', 'a replay does not consume a sequence number');
select results_eq(
  $$select event_id, sequence, at from public.match_events where match_id = 'e1000000-0000-4000-8000-000000000001' order by sequence$$,
  $$values ('e1'::text, 1, 1000::bigint), ('e2', 2, 2000), ('e3', 3, 3000)$$,
  'events are stored in append order with their instant');
select is(
  (select team_id from public.match_events where event_id = 'e1'), 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid,
  'the team is taken from the match, not from the caller');

select throws_ok(
  $$select public.append_match_event('e2000000-0000-4000-8000-000000000002', '{"id":"x","at":1}'::jsonb)$$,
  'P0002', null, 'coachA cannot append to a match of T2');
select throws_ok(
  $$select public.append_match_event('99999999-9999-4999-8999-999999999999', '{"id":"x","at":1}'::jsonb)$$,
  'P0002', null, 'an unknown match is not found');
select throws_ok(
  $$select public.append_match_event('e1000000-0000-4000-8000-000000000001', '[1]'::jsonb)$$,
  '22023', null, 'an event that is not an object is rejected');
select throws_ok(
  $$select public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"at":1}'::jsonb)$$,
  '22023', null, 'an event without an id is rejected');
select throws_ok(
  $$select public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"nat"}'::jsonb)$$,
  '22023', null, 'an event without an instant is rejected');
select throws_ok(
  $$select public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"nat","at":"soon"}'::jsonb)$$,
  '22023', null, 'an event whose instant is not an integer is rejected');
select is((select count(*)::int from public.match_events where match_id = 'e1000000-0000-4000-8000-000000000001'), 3,
  'rejected appends left no row behind');
reset role;

-- coachB -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"b1","at":1}'::jsonb)$$,
  'P0002', null, 'coachB cannot append to a match of T1');
select is(
  (public.append_match_event('e2000000-0000-4000-8000-000000000002', '{"id":"e1","at":1000,"type":"period-started"}'::jsonb))->>'sequence',
  '1', 'sequences and event ids are scoped to each match');
reset role;

-- adminX -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(
  (public.append_match_event('e2000000-0000-4000-8000-000000000002', '{"id":"admin-ev","at":2000}'::jsonb))->>'sequence',
  '2', 'adminX can append to a match of any team');
reset role;

-- coachD (deactivated member of T1) ----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$select public.append_match_event('e1000000-0000-4000-8000-000000000001', '{"id":"d1","at":1}'::jsonb)$$,
  'P0002', null, 'a deactivated coach cannot append');
reset role;

-- the function is security invoker with an empty search path
select is((select prosecdef from pg_proc where oid = 'public.append_match_event(uuid, jsonb, uuid, bigint)'::regprocedure), false,
  'append_match_event is security invoker');
select ok((select proconfig from pg_proc where oid = 'public.append_match_event(uuid, jsonb, uuid, bigint)'::regprocedure) @> array['search_path=""'],
  'append_match_event pins an empty search_path');

select * from finish();
rollback;
