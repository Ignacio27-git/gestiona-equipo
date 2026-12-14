-- live-match (ROADMAP 1.8): events and guests are readable and insertable by members and club admins of the match's
-- team only; UPDATE and DELETE are denied to every role, admin included.
begin;
select plan(30);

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
insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
  ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'seed1', 1, 1000, '{"id":"seed1","at":1000,"type":"period-started"}'),
  ('e2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'seed2', 1, 1000, '{"id":"seed2","at":1000,"type":"period-started"}');
insert into public.match_guests (id, team_id, match_id, name) values
  ('91000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'Guest 1'),
  ('92000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'e2000000-0000-4000-8000-000000000002', 'Guest 2');

-- anon -------------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.match_events$$, '42501', null, 'anon cannot read events');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'x', 9, 1, '{"id":"x"}')$$,
  '42501', null, 'anon cannot write events');
select throws_ok($$select * from public.match_guests$$, '42501', null, 'anon cannot read guests');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'X')$$,
  '42501', null, 'anon cannot write guests');
reset role;

-- coachA (member of T1) --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.match_events), 1, 'coachA sees the events of T1 only');
select lives_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'a-ev', 2, 2000, '{"id":"a-ev","at":2000,"type":"clock-paused"}')$$,
  'coachA can append an event to a match of T1');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values ('e2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'a-x', 2, 2000, '{"id":"a-x"}')$$,
  '42501', null, 'coachA cannot append an event to a match of T2');
select throws_ok($$update public.match_events set at = 5 where event_id = 'seed1'$$, '42501', null, 'coachA cannot update an event');
select throws_ok($$delete from public.match_events where event_id = 'seed1'$$, '42501', null, 'coachA cannot delete an event');
select is((select count(*)::int from public.match_guests), 1, 'coachA sees the guests of T1 only');
select lives_ok(
  $$insert into public.match_guests (team_id, match_id, name, shirt_number) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'Pablo', 12)$$,
  'coachA can add a guest to a match of T1');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'e2000000-0000-4000-8000-000000000002', 'X')$$,
  '42501', null, 'coachA cannot add a guest to a match of T2');
select throws_ok($$update public.match_guests set name = 'Edited' where name = 'Guest 1'$$, '42501', null, 'coachA cannot update a guest');
select throws_ok($$delete from public.match_guests where name = 'Guest 1'$$, '42501', null, 'coachA cannot delete a guest');
reset role;

-- coachB (member of T2) --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.match_events where match_id = 'e1000000-0000-4000-8000-000000000001'), 0, 'coachB sees no event of T1');
select is((select count(*)::int from public.match_events), 1, 'coachB sees only the events of T2');
select is((select count(*)::int from public.match_guests where match_id = 'e1000000-0000-4000-8000-000000000001'), 0, 'coachB sees no guest of T1');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b-x', 9, 1, '{"id":"b-x"}')$$,
  '42501', null, 'coachB cannot append an event to a match of T1');
select throws_ok(
  $$insert into public.match_guests (team_id, match_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1000000-0000-4000-8000-000000000001', 'X')$$,
  '42501', null, 'coachB cannot add a guest to a match of T1');
reset role;

-- adminX (admin, no memberships) -----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.match_events), 3, 'adminX sees the events of every team');
select is((select count(*)::int from public.match_guests), 3, 'adminX sees the guests of every team');
select lives_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values ('e2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'admin-ev', 2, 2000, '{"id":"admin-ev"}')$$,
  'adminX can append an event to any team');
select lives_ok(
  $$insert into public.match_guests (team_id, match_id, name) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'e2000000-0000-4000-8000-000000000002', 'Admin guest')$$,
  'adminX can add a guest to any team');
select throws_ok($$update public.match_events set at = 5 where event_id = 'seed2'$$, '42501', null, 'adminX cannot update an event');
select throws_ok($$delete from public.match_events where event_id = 'seed2'$$, '42501', null, 'adminX cannot delete an event');
select throws_ok($$update public.match_guests set name = 'Edited' where name = 'Guest 2'$$, '42501', null, 'adminX cannot update a guest');
select throws_ok($$delete from public.match_guests where name = 'Guest 2'$$, '42501', null, 'adminX cannot delete a guest');
reset role;

-- coachD (deactivated member of T1) --------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.match_events), 0, 'a deactivated coach sees no event');
select is((select count(*)::int from public.match_guests), 0, 'a deactivated coach sees no guest');
select throws_ok(
  $$insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values ('e1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd-x', 9, 1, '{"id":"d-x"}')$$,
  '42501', null, 'a deactivated coach cannot append an event');
reset role;

select * from finish();
rollback;
