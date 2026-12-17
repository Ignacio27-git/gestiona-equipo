-- team_sources (ROADMAP 3.1, RTO-9): admin-only select/insert, no update/delete for anyone, and the
-- create_team_with_source RPC creates team, first kit and source atomically (security invoker).
begin;
select plan(24);

insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}', null),
  ('33333333-3333-3333-3333-333333333333', 'adminx@example.test', '{"display_name":"Admin X"}', null);
insert into app_private.club_admins (user_id) values ('33333333-3333-3333-3333-333333333333');
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}');
insert into public.memberships (team_id, user_id) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111');
insert into public.team_sources (team_id, calendar_url, team_url) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'https://www.rfaf.es/cal', 'https://www.rfaf.es/team');

-- Schema -------------------------------------------------------------------------------------
select has_table('public', 'team_sources', 'public.team_sources exists');
select is(
  (select relrowsecurity from pg_class where oid = 'public.team_sources'::regclass),
  true, 'RLS is on for team_sources');
select col_is_pk('public', 'team_sources', array['team_id'], 'team_sources pk is team_id');
select is(has_table_privilege('authenticated', 'public.team_sources', 'UPDATE'), false, 'authenticated has no UPDATE grant');
select is(has_table_privilege('authenticated', 'public.team_sources', 'DELETE'), false, 'authenticated has no DELETE grant');
select is(has_table_privilege('authenticated', 'public.team_sources', 'SELECT'), true, 'authenticated has SELECT');
select is(has_table_privilege('authenticated', 'public.team_sources', 'INSERT'), true, 'authenticated has INSERT');
select is(has_table_privilege('anon', 'public.team_sources', 'select,insert,update,delete'), false, 'anon has no privileges');

-- RPC hardening ------------------------------------------------------------------------------
select ok(
  (select proconfig from pg_proc where oid = 'public.create_team_with_source(text, jsonb, text, text, text)'::regprocedure) @> array['search_path=""'],
  'create_team_with_source pins an empty search_path');
select is(
  (select prosecdef from pg_proc where oid = 'public.create_team_with_source(text, jsonb, text, text, text)'::regprocedure),
  false, 'create_team_with_source is security invoker');
select is(has_function_privilege('anon', 'public.create_team_with_source(text, jsonb, text, text, text)', 'execute'), false, 'anon cannot execute the RPC');
select is(has_function_privilege('public', 'public.create_team_with_source(text, jsonb, text, text, text)', 'execute'), false, 'public cannot execute the RPC');
select is(has_function_privilege('authenticated', 'public.create_team_with_source(text, jsonb, text, text, text)', 'execute'), true, 'authenticated can execute the RPC');
select is(
  (select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname = 'create_team'),
  1, 'create_team is not overloaded');

-- adminX -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.team_sources where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 1, 'adminX can select');
select lives_ok(
  $$select public.create_team_with_source('Linked FC', '{"playersOnField":7}'::jsonb, 'Home', 'https://www.rfaf.es/c', 'https://www.rfaf.es/t')$$,
  'adminX creates a team with its source');
select is(
  (select count(*)::int from public.teams t
     join public.kits k on k.team_id = t.id
     join public.team_sources s on s.team_id = t.id
    where t.name = 'Linked FC' and k.name = 'Home' and s.calendar_url = 'https://www.rfaf.es/c' and s.team_url = 'https://www.rfaf.es/t'),
  1, 'team, kit and source exist together');
select throws_ok(
  $$select public.create_team_with_source('Broken FC', '{"playersOnField":7}'::jsonb, 'Home', '', 'https://www.rfaf.es/t')$$,
  '23514', null, 'an invalid source is rejected');
select is((select count(*)::int from public.teams where name = 'Broken FC'), 0, 'a failed source insert leaves no team (and so no kit) behind');
select throws_ok($$update public.team_sources set team_url = 'https://www.rfaf.es/x'$$, '42501', null, 'adminX cannot update a source');
select throws_ok($$delete from public.team_sources$$, '42501', null, 'adminX cannot delete a source');
reset role;

-- coachA (member of Team 1) ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.team_sources), 0, 'a coach member sees no source');
select throws_ok(
  $$insert into public.team_sources (team_id, calendar_url, team_url) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'https://a/', 'https://b/')$$,
  '42501', null, 'a coach cannot insert a source');
reset role;

-- anon ---------------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.team_sources$$, '42501', null, 'anon cannot read sources');
reset role;

select * from finish();
rollback;
