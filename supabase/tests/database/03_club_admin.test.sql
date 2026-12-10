-- S-TA-7..11, S-TA-15, TA-4: admin powers, and the admin flag is not readable or writable by anyone through the API.
begin;
select plan(22);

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

-- Totals as the database owner: the local database may hold rows from other runs (e2e fixtures), so counts are relative.
select set_config('test.teams_total', (select count(*) from public.teams)::text, true);
select set_config('test.memberships_total', (select count(*) from public.memberships)::text, true);
select set_config('test.profiles_total', (select count(*) from public.profiles)::text, true);

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.teams), current_setting('test.teams_total')::int, 'adminX (no memberships) sees all teams');
select is((select count(*)::int from public.memberships), current_setting('test.memberships_total')::int, 'adminX sees all memberships');
select is((select count(*)::int from public.profiles), current_setting('test.profiles_total')::int, 'adminX sees all profiles');
select is((select public.is_club_admin()), true, 'public.is_club_admin() is true for adminX');

select lives_ok(
  $$insert into public.memberships (team_id, user_id) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '22222222-2222-2222-2222-222222222222')$$,
  'adminX can assign coachB to T1');
select lives_ok(
  $$insert into public.teams (id, name, format) values ('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3', 'Team 3', '{"playersOnField":11}')$$,
  'adminX can create a team');
select results_eq(
  $$with u as (update public.teams set name = 'Team 3b' where id = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3' returning 1) select count(*)::int from u$$,
  array[1], 'adminX can edit a team');
select results_eq(
  $$with d as (delete from public.memberships where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' and user_id = '11111111-1111-1111-1111-111111111111' returning 1) select count(*)::int from d$$,
  array[1], 'adminX can remove coachA from T1');
select throws_ok($$delete from public.teams where id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'$$, '42501', null, 'adminX cannot delete a team');
select throws_ok($$select * from app_private.club_admins$$, '42501', null, 'adminX cannot read app_private.club_admins');
select throws_ok(
  $$insert into app_private.club_admins (user_id) values ('11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'adminX cannot grant admin through the API');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select results_eq(
  'select id from public.teams order by name',
  array['a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid, 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'::uuid], 'coachB now sees T1 and T2');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.teams), 0, 'coachA no longer sees T1 after the removal');
select is((select public.is_club_admin()), false, 'public.is_club_admin() is false for a coach');
select throws_ok($$select * from app_private.club_admins$$, '42501', null, 'a coach cannot read app_private.club_admins');
select throws_ok(
  $$insert into app_private.club_admins (user_id) values ('11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'a coach cannot make themselves admin');

reset role;
select is((select count(*)::int from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'), 1, 'coachA profile is untouched by the removal');
select is((select count(*)::int from auth.users where id = '11111111-1111-1111-1111-111111111111'), 1, 'coachA account is untouched by the removal');

select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', true);
set local role authenticated;

select results_eq(
  $$select t.id from public.teams t join public.memberships m on m.team_id = t.id where m.user_id = (select auth.uid()) order by t.name$$,
  array['a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'::uuid], 'adminC my-teams query (membership scoped) returns only T1');
select is((select count(*)::int from public.teams where name in ('Team 1', 'Team 2')), 2, 'adminC admin list returns T1 and T2');

reset role;
select is((select count(*)::int from public.teams), current_setting('test.teams_total')::int + 1, 'the admin-created team persists');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.teams where name = 'Team 3b'), 0, 'a coach without membership does not see the admin-created team');

select * from finish();
rollback;
