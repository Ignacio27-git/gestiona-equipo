-- S-TA-1, S-TA-13, S-TA-14, S-TA-16: schema shape, checks, uniqueness and foreign keys.
begin;
select plan(22);

select has_table('public', 'teams', 'public.teams exists');
select has_table('public', 'memberships', 'public.memberships exists');
select has_table('public', 'profiles', 'public.profiles exists');
select has_table('app_private', 'club_admins', 'app_private.club_admins exists');

select is((select relrowsecurity from pg_class where oid = 'public.teams'::regclass), true, 'RLS is on for teams');
select is((select relrowsecurity from pg_class where oid = 'public.memberships'::regclass), true, 'RLS is on for memberships');
select is((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), true, 'RLS is on for profiles');

select col_is_pk('public', 'memberships', array['team_id', 'user_id'], 'memberships pk is (team_id, user_id)');
select fk_ok('public', 'memberships', 'team_id', 'public', 'teams', 'id', 'memberships.team_id references teams');
select fk_ok('public', 'memberships', 'user_id', 'auth', 'users', 'id', 'memberships.user_id references auth.users');
select fk_ok('public', 'profiles', 'user_id', 'auth', 'users', 'id', 'profiles.user_id references auth.users');
select has_trigger('public', 'teams', 'teams_set_updated_at', 'teams stamps updated_at');

-- Fixtures (run as the migration owner, which bypasses RLS).
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}'),
  ('22222222-2222-2222-2222-222222222222', 'coachb@example.test', '{"display_name":"Coach B"}');
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":8}');
insert into public.memberships (team_id, user_id) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111');

select is(
  (select role from public.memberships where user_id = '11111111-1111-1111-1111-111111111111'),
  'coach', 'membership role defaults to coach');

select throws_ok(
  $$insert into public.memberships (team_id, user_id, role) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', '22222222-2222-2222-2222-222222222222', 'owner')$$,
  '23514', null, 'a role other than coach violates the check');
select throws_ok(
  $$insert into public.memberships (team_id, user_id) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111')$$,
  '23505', null, 'a duplicate (team, user) violates the primary key');
select throws_ok(
  $$insert into public.teams (name, format) values ('Bad format', '"F7"'::jsonb)$$,
  '23514', null, 'a non-object format violates the check');
select throws_ok(
  $$insert into public.teams (name, format) values ('Array format', '[7]'::jsonb)$$,
  '23514', null, 'an array format violates the check');
select throws_ok(
  $$insert into public.teams (name, format) values ('   ', '{}'::jsonb)$$,
  '23514', null, 'a blank team name violates the check');
select lives_ok(
  $$insert into public.teams (name, format) values ('Valid', '{"playersOnField":7}'::jsonb)$$,
  'a valid team inserts');

select throws_ok(
  $$delete from public.teams where id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'$$,
  '23503', null, 'deleting a team that still has memberships is restricted');

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is(
  (select count(*)::int from public.memberships where user_id = '11111111-1111-1111-1111-111111111111'),
  0, 'deleting the auth user cascades its memberships');
select is(
  (select count(*)::int from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'),
  0, 'deleting the auth user cascades its profile');

select * from finish();
rollback;
