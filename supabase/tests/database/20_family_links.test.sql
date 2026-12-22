-- family-link (ROADMAP 5.1, D-07): the hash-only link table, its RLS by role, and the anon-callable family_calendar RPC.
-- S-FL-8/9/12, S-FC-5/9/10: no anon table access, a narrow security-definer RPC, a pinned key whitelist, a null
-- result for any unknown, revoked or malformed hash.
begin;
select plan(56);

-- Fixtures (run as the migration owner, which bypasses RLS).
-- coachA: member of T1. coachB: member of T2. adminX: admin only. coachD: deactivated (banned) member of T1.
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
-- Team 2 has an active link (hash h2) and four matches: two on one day (timed first, to be confirmed last), one
-- earlier day, and one archived. Team 1 has a match too, which must never show up in Team 2's calendar.
insert into public.team_family_links (team_id, token_hash) values
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', repeat('b', 64));
insert into public.matches (team_id, opponent, is_home, match_date, kickoff_at, round, competition, format, archived_at) values
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Late FC', true, '2026-12-28', null, null, null, '{"playersOnField":7}', null),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Early FC', false, '2026-12-28', '2026-12-28 10:00+01', 7, '4a Andaluza', '{"playersOnField":7}', null),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Past FC', true, '2026-12-10', null, null, null, '{"playersOnField":7}', null),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Archived FC', true, '2026-12-11', null, null, null, '{"playersOnField":7}', now()),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Other Team FC', true, '2026-12-12', null, null, null, '{"playersOnField":7}', null);

-- Schema -------------------------------------------------------------------------------------
select has_table('public', 'team_family_links', 'public.team_family_links exists');
select is(
  (select relrowsecurity from pg_class where oid = 'public.team_family_links'::regclass),
  true, 'RLS is on for team_family_links');
select col_is_pk('public', 'team_family_links', array['team_id'], 'one link per team: the pk is team_id');
select columns_are('public', 'team_family_links', array['team_id', 'token_hash', 'created_at', 'rotated_at'],
  'the table holds only the team, the hash and the two dates');
select throws_ok(
  $$insert into public.team_family_links (team_id, token_hash) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'not-a-hash')$$,
  '23514', null, 'a malformed hash is rejected by the check');
select throws_ok(
  $$insert into public.team_family_links (team_id, token_hash) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', upper(repeat('b', 64)))$$,
  '23514', null, 'an uppercase hash is rejected by the check');
select throws_ok(
  $$insert into public.team_family_links (team_id, token_hash) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', repeat('b', 64))$$,
  '23505', null, 'a hash already used by another team is rejected by the unique constraint');

-- Grants and RPC hardening -------------------------------------------------------------------
select is(has_column_privilege('authenticated', 'public.team_family_links', 'token_hash', 'select'), false, 'authenticated cannot select token_hash');
select is(has_column_privilege('authenticated', 'public.team_family_links', 'team_id', 'select'), true, 'authenticated can select team_id');
select is(has_column_privilege('authenticated', 'public.team_family_links', 'created_at', 'select'), true, 'authenticated can select created_at');
select is(has_column_privilege('authenticated', 'public.team_family_links', 'rotated_at', 'select'), true, 'authenticated can select rotated_at');
select is(has_column_privilege('authenticated', 'public.team_family_links', 'team_id', 'update'), false, 'a link cannot be moved to another team');
select is(has_column_privilege('authenticated', 'public.team_family_links', 'token_hash', 'update'), true, 'authenticated can replace the hash');
select is(has_table_privilege('authenticated', 'public.team_family_links', 'insert,delete'), true, 'authenticated can insert and delete');
select is(has_any_column_privilege('anon', 'public.team_family_links', 'select,insert,update,references'), false, 'anon has no column privilege on the table');
select is(has_table_privilege('anon', 'public.team_family_links', 'select,insert,update,delete'), false, 'anon has no table privilege');
select is(
  (select prosecdef from pg_proc where oid = 'public.family_calendar(text)'::regprocedure),
  true, 'family_calendar is security definer');
select ok(
  (select proconfig from pg_proc where oid = 'public.family_calendar(text)'::regprocedure) @> array['search_path=""'],
  'family_calendar pins an empty search_path');
select is(has_function_privilege('anon', 'public.family_calendar(text)', 'execute'), true, 'anon can execute family_calendar');
select is(has_function_privilege('authenticated', 'public.family_calendar(text)', 'execute'), false, 'authenticated cannot execute family_calendar');
select is(
  (select count(*)::int from pg_proc p
    where p.oid = 'public.family_calendar(text)'::regprocedure and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)),
  0, 'PUBLIC cannot execute family_calendar');

-- coachA (member of Team 1) ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok($$select token_hash from public.team_family_links$$, '42501', null, 'a member cannot read the hash');
select is((select count(*)::int from public.team_family_links), 0, 'a member sees no link of another team');
select lives_ok(
  $$insert into public.team_family_links (team_id, token_hash) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', repeat('a', 64))$$,
  'a member creates the link of their team');
select is(
  (select count(*)::int from public.team_family_links where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  1, 'a member sees the link row of their team');
select throws_ok(
  $$insert into public.team_family_links (team_id, token_hash) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', repeat('c', 64))$$,
  '42501', null, 'a member cannot create the link of another team');
select results_eq(
  $$with u as (update public.team_family_links set token_hash = repeat('d', 64), rotated_at = now()
               where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1) select count(*)::int from u$$,
  array[1], 'a member regenerates the link of their team');
select results_eq(
  $$with u as (update public.team_family_links set token_hash = repeat('e', 64)
               where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1) select count(*)::int from u$$,
  array[0], 'a member cannot regenerate the link of another team');
select results_eq(
  $$with d as (delete from public.team_family_links where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1) select count(*)::int from d$$,
  array[0], 'a member cannot delete the link of another team');
select throws_ok(
  $$update public.team_family_links set team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'$$,
  '42501', null, 'a link cannot be moved to another team');
reset role;

select is(
  (select token_hash from public.team_family_links where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'),
  repeat('b', 64), 'the other team link is untouched');

-- coachB (member of Team 2) cannot touch Team 1 either ----------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select results_eq(
  $$with d as (delete from public.team_family_links where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1) select count(*)::int from d$$,
  array[0], 'a coach of another team cannot delete the link');
reset role;
select is((select count(*)::int from public.team_family_links where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'), 1, 'the link of Team 1 survives');

-- adminX (club admin, not a member) ----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.team_family_links), 2, 'the club admin sees the links of every team');
select results_eq(
  $$with u as (update public.team_family_links set token_hash = repeat('f', 64), rotated_at = now()
               where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1) select count(*)::int from u$$,
  array[1], 'the club admin regenerates a link');
select results_eq(
  $$with d as (delete from public.team_family_links where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1) select count(*)::int from d$$,
  array[1], 'the club admin deactivates a link');
select lives_ok(
  $$insert into public.team_family_links (team_id, token_hash) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', repeat('9', 64))$$,
  'the club admin creates a link');
reset role;

-- coachD (deactivated member of Team 1) -----------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$insert into public.team_family_links (team_id, token_hash) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', repeat('8', 64))$$,
  '42501', null, 'a deactivated member cannot create a link');
select results_eq(
  $$with d as (delete from public.team_family_links where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' returning 1) select count(*)::int from d$$,
  array[0], 'a deactivated member cannot delete a link');
reset role;

-- anon: no table access, only the RPC ---------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok($$select * from public.team_family_links$$, '42501', null, 'anon cannot select links');
select throws_ok($$insert into public.team_family_links (team_id, token_hash) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', repeat('7', 64))$$, '42501', null, 'anon cannot insert links');
select throws_ok($$delete from public.team_family_links$$, '42501', null, 'anon cannot delete links');
select throws_ok($$select * from public.matches$$, '42501', null, 'anon cannot read matches directly');

-- family_calendar (S-FC-9/10, S-FC-5) ---------------------------------------------------------
select is(
  (select array(select jsonb_object_keys(public.family_calendar(repeat('b', 64))) order by 1)),
  array['archived_scorers', 'matches', 'players', 'team_name'],
  'the result carries exactly the team name, the matches, the players and the archived scorers (5.2 contract)');
select is(
  (select array(select jsonb_object_keys(public.family_calendar(repeat('b', 64)) -> 'matches' -> 0) order by 1)),
  array['competition', 'events', 'format', 'guests', 'is_home', 'kickoff_at', 'match_date', 'opponent', 'round'],
  'a match carries exactly the whitelisted fields (no ids; events are score-only, pinned in 21_family_season)');
select is(public.family_calendar(repeat('b', 64)) ->> 'team_name', 'Team 2', 'the team name is returned');
select is(
  (select array(select m ->> 'opponent' from jsonb_array_elements(public.family_calendar(repeat('b', 64)) -> 'matches') m)),
  array['Past FC', 'Early FC', 'Late FC'],
  'matches of that team only, archived excluded, by day then timed before to-be-confirmed');
select is(
  public.family_calendar(repeat('b', 64)) -> 'matches' -> 1,
  '{"round":7,"is_home":false,"opponent":"Early FC","kickoff_at":"2026-12-28T09:00:00+00:00","match_date":"2026-12-28","competition":"4a Andaluza","format":{"playersOnField":7},"events":[],"guests":[]}'::jsonb,
  'a match carries its values, a null kickoff stays null');
select is(
  public.family_calendar(repeat('b', 64)) -> 'matches' -> 2 -> 'kickoff_at',
  'null'::jsonb, 'an unknown kickoff is a json null');
select is(public.family_calendar(repeat('c', 64)), null::jsonb, 'an unknown hash returns null');
select is(public.family_calendar('abc'), null::jsonb, 'a malformed hash returns null');
select is(public.family_calendar(upper(repeat('b', 64))), null::jsonb, 'an uppercase hash returns null');
select is(public.family_calendar(null), null::jsonb, 'a null hash returns null');
reset role;

-- Revocation: a rotated and a deleted hash stop working at once ---------------------------------
update public.team_family_links set token_hash = repeat('1', 64), rotated_at = now() where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
set local role anon;
select is(public.family_calendar(repeat('b', 64)), null::jsonb, 'a rotated hash returns null');
select is(public.family_calendar(repeat('1', 64)) ->> 'team_name', 'Team 2', 'the new hash works');
reset role;
delete from public.team_family_links where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
set local role anon;
select is(public.family_calendar(repeat('1', 64)), null::jsonb, 'a deleted link returns null');
reset role;

select * from finish();
rollback;
