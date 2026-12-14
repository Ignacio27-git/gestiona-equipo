-- S-TA-3, 4, 5, 6 and TA-6: a coach only sees and touches what belongs to their own team.
begin;
select plan(15);

-- Fixtures (run as the migration owner, which bypasses RLS).
-- coachA: member of T1. coachB: member of T2. adminX: admin only. adminC: admin and member of T1.
-- coachD: deactivated (banned) member of T1.
insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}', null),
  ('22222222-2222-2222-2222-222222222222', 'coachb@example.test', '{"display_name":"Coach B"}', null),
  ('33333333-3333-3333-3333-333333333333', 'adminx@example.test', '{"display_name":"Admin X"}', null),
  ('44444444-4444-4444-4444-444444444444', 'adminc@example.test', '{"display_name":"Admin C"}', null),
  ('55555555-5555-5555-5555-555555555555', 'coachd@example.test', '{"display_name":"Coach D"}', now() + interval '100 years');
insert into app_private.club_admins (user_id) values
  ('33333333-3333-3333-3333-333333333333'),
  ('44444444-4444-4444-4444-444444444444');
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":7}');
insert into public.memberships (team_id, user_id) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', '22222222-2222-2222-2222-222222222222'),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '44444444-4444-4444-4444-444444444444'),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '55555555-5555-5555-5555-555555555555');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select results_eq('select id from public.teams order by name', array['a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid], 'coachA sees only T1');
select is((select count(*)::int from public.memberships where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'), 0, 'coachA sees no membership of T2');
select results_eq('select user_id from public.memberships', array['11111111-1111-1111-1111-111111111111'::uuid], 'coachA sees only their own membership row, not co-members');
select results_eq('select user_id from public.profiles', array['11111111-1111-1111-1111-111111111111'::uuid], 'coachA sees only their own profile');

select results_eq(
  $$with u as (update public.teams set name = 'Hacked' where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1) select count(*)::int from u$$,
  array[0], 'coachA cannot update T2');
select results_eq(
  $$with u as (update public.teams set name = 'Renamed' where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1) select count(*)::int from u$$,
  array[0], 'coachA cannot update even their own team');
select throws_ok($$delete from public.teams where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'$$, '42501', null, 'coachA cannot delete a team');
select throws_ok(
  $$insert into public.memberships (team_id, user_id) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', '11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'coachA cannot add themselves to T2');
select throws_ok(
  $$insert into public.memberships (team_id, user_id) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'coachA cannot add coachB to their own team');
select results_eq(
  $$with d as (delete from public.memberships where user_id = '22222222-2222-2222-2222-222222222222' returning 1) select count(*)::int from d$$,
  array[0], 'coachA cannot remove another user from a team');
select throws_ok(
  $$insert into public.teams (name, format) values ('Mine', '{}'::jsonb)$$,
  '42501', null, 'coachA cannot create a team');
select throws_ok(
  $$update public.profiles set display_name = 'Renamed' where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'coachA cannot edit their own profile in 1.5');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select results_eq('select id from public.teams', array['b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'::uuid], 'coachB sees only T2');
select results_eq('select team_id from public.memberships', array['b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'::uuid], 'coachB sees only their own membership row');

reset role;
select is(
  (select name from public.teams where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 'Team 1', 'the failed writes changed nothing');

select * from finish();
rollback;
