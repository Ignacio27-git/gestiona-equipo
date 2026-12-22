-- S-TA-2, S-TA-12, TA-5: anon has no access, and the RLS helpers are hardened.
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

set local role anon;
select set_config('request.jwt.claims', '', true);

select throws_ok('select * from public.teams', '42501', null, 'anon cannot select teams');
select throws_ok('select * from public.memberships', '42501', null, 'anon cannot select memberships');
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot select profiles');
select throws_ok('select * from app_private.club_admins', '42501', null, 'anon cannot select club_admins');
select throws_ok($$insert into public.teams (name, format) values ('x', '{}'::jsonb)$$, '42501', null, 'anon cannot insert teams');
select throws_ok($$update public.teams set name = 'x'$$, '42501', null, 'anon cannot update teams');
select throws_ok($$delete from public.memberships$$, '42501', null, 'anon cannot delete memberships');
select throws_ok('select public.is_club_admin()', '42501', null, 'anon cannot call public.is_club_admin()');
select throws_ok('select app_rls.is_club_admin()', '42501', null, 'anon cannot call the app_rls helpers');

reset role;

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app_rls'),
  4, 'app_rls holds exactly the four helpers');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app_rls' and p.prosecdef and 'search_path=""' = any (p.proconfig)),
  4, 'every app_rls helper is security definer with an empty search_path');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app_rls' and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon cannot execute any app_rls helper');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app_rls' and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)),
  0, 'PUBLIC cannot execute any app_rls helper');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app_rls' and has_function_privilege('authenticated', p.oid, 'execute')),
  4, 'authenticated can execute the app_rls helpers');
select is(
  (select prosecdef from pg_proc where oid = 'public.is_club_admin()'::regprocedure),
  false, 'the public wrapper is security invoker');
select is(
  (select has_function_privilege('anon', 'public.is_club_admin()', 'execute')),
  false, 'anon cannot execute the public wrapper');
select is(
  (select has_function_privilege('authenticated', 'public.is_club_admin()', 'execute')),
  true, 'authenticated can execute the public wrapper');
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and table_name in ('teams', 'memberships', 'profiles') and grantee in ('anon', 'PUBLIC')),
  0, 'anon and PUBLIC hold no table grants on the new tables');
select is(
  (select has_schema_privilege('authenticated', 'app_private', 'usage')),
  false, 'authenticated has no usage on app_private');
select is(
  (select has_schema_privilege('authenticated', 'app_rls', 'usage')),
  true, 'authenticated has usage on app_rls');

-- family-link (S-FL-12): anon holds no table privilege anywhere in public, and family_calendar is the single
-- deliberate public function it can execute.
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')),
  0, 'anon and PUBLIC hold no table grants in public (team_family_links included)');
select is(
  (select array(select p.proname::text from pg_proc p
    where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') order by 1)),
  array['family_calendar'], 'family_calendar is the only public function anon can execute');

select * from finish();
rollback;
