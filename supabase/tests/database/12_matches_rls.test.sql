-- match-calendar (ROADMAP 1.7): match access by role. Members and club admins read and write; nobody hard-deletes.
begin;
select plan(18);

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

-- anon -------------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.matches$$, '42501', null, 'anon cannot read matches');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'X', true, '2026-12-20', '{}')$$,
  '42501', null, 'anon cannot write matches');
reset role;

-- coachA (member of T1) --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Granada', false, '2026-12-27', '{"playersOnField":7}')$$,
  'coachA can add a match to T1');
select is((select count(*)::int from public.matches), 2, 'coachA sees the matches of T1 only');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'X', true, '2026-12-20', '{}')$$,
  '42501', null, 'coachA cannot add a match to T2');
select results_eq(
  $$with u as (update public.matches set opponent = 'Edited' where id = 'e1000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from u$$,
  array[1], 'coachA can edit a match of T1');
select results_eq(
  $$with u as (update public.matches set archived_at = now() where id = 'e1000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from u$$,
  array[1], 'coachA can archive a match of T1');
select results_eq(
  $$with u as (update public.matches set archived_at = null where id = 'e1000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from u$$,
  array[1], 'coachA can restore a match of T1');
select results_eq(
  $$with u as (update public.matches set opponent = 'Hacked' where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1) select count(*)::int from u$$,
  array[0], 'coachA cannot edit matches of T2');
select throws_ok(
  $$update public.matches set team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' where id = 'e1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'a match cannot be moved to another team');
select throws_ok($$delete from public.matches where id = 'e1000000-0000-4000-8000-000000000001'$$, '42501', null, 'coachA cannot delete a match');
reset role;

-- coachB (member of T2) --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::int from public.matches where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  0, 'coachB sees no match of T1');
select results_eq(
  $$with u as (update public.matches set archived_at = now() where id = 'e1000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from u$$,
  array[0], 'coachB cannot archive a match of T1');
select is((select count(*)::int from public.matches), 1, 'coachB sees only the match of T2');
reset role;

-- adminX (admin, no memberships) -----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.matches), 3, 'adminX sees the matches of every team');
select lives_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Admin match', true, '2026-12-20', '{"playersOnField":7}')$$,
  'adminX can add a match to T2');
select throws_ok($$delete from public.matches where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'$$, '42501', null, 'adminX cannot delete matches');
reset role;

-- coachD (deactivated member of T1) --------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.matches), 0, 'a deactivated coach sees no match');
reset role;

select * from finish();
rollback;
