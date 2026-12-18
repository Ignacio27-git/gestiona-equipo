-- rfaf-refresh (ROADMAP 3.3): source_ref columns, write guard, team_source_state read RPC (part A) and the
-- shared per-row decision of import_team_from_source (part B).
begin;
select plan(43);

insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}', null),
  ('33333333-3333-3333-3333-333333333333', 'adminx@example.test', '{"display_name":"Admin X"}', null);
insert into app_private.club_admins (user_id) values ('33333333-3333-3333-3333-333333333333');
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":9}');
insert into public.memberships (team_id, user_id) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111');

-- Schema (RR-12) -----------------------------------------------------------------------------
select has_column('public', 'players', 'source_ref', 'players.source_ref exists');
select has_column('public', 'matches', 'source_ref', 'matches.source_ref exists');
select col_type_is('public', 'players', 'source_ref', 'text', 'players.source_ref is text');
select col_type_is('public', 'matches', 'source_ref', 'text', 'matches.source_ref is text');
select col_is_null('public', 'players', 'source_ref', 'players.source_ref is nullable');
select col_is_null('public', 'matches', 'source_ref', 'matches.source_ref is nullable');
select is(
  (select count(*)::int from pg_indexes
    where schemaname = 'public' and indexdef ilike '%unique%(team_id, source_ref)%where%source_ref is not null%'
      and tablename in ('players', 'matches')),
  2, 'both tables have a partial unique index on (team_id, source_ref)');

-- Grants (RR-12, RR-13) ----------------------------------------------------------------------
select is(has_column_privilege('authenticated', 'public.players', 'source_ref', 'UPDATE'), true, 'players.source_ref has a column UPDATE grant');
select is(has_column_privilege('authenticated', 'public.matches', 'source_ref', 'UPDATE'), true, 'matches.source_ref has a column UPDATE grant');
select is(has_column_privilege('authenticated', 'public.players', 'team_id', 'UPDATE'), false, 'no other new UPDATE grant on players');
select is(has_table_privilege('authenticated', 'public.team_sources', 'UPDATE'), false, 'team_sources still has no UPDATE grant');
select is(has_table_privilege('authenticated', 'public.team_sources', 'DELETE'), false, 'team_sources still has no DELETE grant');

-- adminX creates the fixtures: only an admin may write a source_ref (the guard also stops the table owner,
-- because auth.uid() is null outside a session).
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

insert into public.players (id, team_id, name, sort_order, source_ref) values
  ('c0000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Linked One', 0, 'p:linked one'),
  ('c0000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Manual One', 1, null),
  ('c0000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Manual Two', 2, null);
insert into public.matches (id, team_id, opponent, is_home, match_date, round, format, source_ref, archived_at) values
  ('d0000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Linked Rival', true, '2027-01-10', 1, '{"playersOnField":7}', 'm:1:h:linked rival', null),
  ('d0000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Manual Rival', false, '2027-01-17', 2, '{"playersOnField":7}', null, null),
  ('d0000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Gone Rival', true, '2027-01-24', 3, '{"playersOnField":7}', null, now());
reset role;
insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
  ('d0000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e1', 1, 1000, '{"id":"e1","type":"x"}');

set local role authenticated;

-- Length bounds and uniqueness (RR-12 S5) ----------------------------------------------------
select throws_ok(
  $$insert into public.players (team_id, name, sort_order, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Empty Ref', 9, '')$$,
  '23514', null, 'an empty player source_ref is rejected');
select throws_ok(
  $$insert into public.players (team_id, name, sort_order, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Long Ref', 9, repeat('x', 201))$$,
  '23514', null, 'a 201-character player source_ref is rejected');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Long Ref', true, '2027-03-01', '{"playersOnField":7}', repeat('x', 201))$$,
  '23514', null, 'a 201-character match source_ref is rejected');
select lives_ok(
  $$insert into public.players (team_id, name, sort_order, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Max Ref', 9, repeat('x', 200))$$,
  'a 200-character source_ref is accepted');
select throws_ok(
  $$insert into public.players (team_id, name, sort_order, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Dup Ref', 10, 'p:linked one')$$,
  '23505', null, 'the same player source_ref twice in one team is rejected');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Dup Ref', true, '2027-03-01', '{"playersOnField":7}', 'm:1:h:linked rival')$$,
  '23505', null, 'the same match source_ref twice in one team is rejected');
select lives_ok(
  $$insert into public.players (team_id, name, sort_order, source_ref) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Other Team', 0, 'p:linked one')$$,
  'the same source_ref in another team is accepted');
select is(
  (select count(*)::int from public.players where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1' and source_ref is null),
  2, 'several NULL source_refs coexist in one team');

-- Set-once for the admin (RR-12 S6) ----------------------------------------------------------
select lives_ok(
  $$update public.players set source_ref = 'p:manual one' where id = 'c0000000-0000-0000-0000-000000000002'$$,
  'an admin sets a source_ref on a NULL row');
select throws_ok(
  $$update public.players set source_ref = 'p:other' where id = 'c0000000-0000-0000-0000-000000000002'$$,
  '42501', null, 'an admin cannot change a non-null player source_ref');
select throws_ok(
  $$update public.matches set source_ref = null where id = 'd0000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'an admin cannot clear a non-null match source_ref');
select lives_ok(
  $$update public.matches set source_ref = 'm:2:a:manual rival' where id = 'd0000000-0000-0000-0000-000000000002'$$,
  'an admin sets a source_ref on a NULL match');
reset role;

-- coachA: ordinary edits stay allowed, source_ref does not (RR-12 S6/S7) ----------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$update public.players set name = 'Renamed By Coach' where id = 'c0000000-0000-0000-0000-000000000003'$$,
  'a coach can still rename a player');
select lives_ok(
  $$update public.matches set match_date = '2027-02-14' where id = 'd0000000-0000-0000-0000-000000000001'$$,
  'a coach can still re-date a match');
select throws_ok(
  $$update public.players set source_ref = 'p:coach' where id = 'c0000000-0000-0000-0000-000000000003'$$,
  '42501', null, 'a coach cannot set a player source_ref');
select throws_ok(
  $$insert into public.players (team_id, name, sort_order, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Coach Ref', 11, 'p:coach ref')$$,
  '42501', null, 'a coach cannot insert a player with a source_ref');
select throws_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Coach Ref', true, '2027-03-02', '{"playersOnField":7}', 'm:1:h:coach')$$,
  '42501', null, 'a coach cannot insert a match with a source_ref');
select lives_ok(
  $$insert into public.players (team_id, name, sort_order) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Coach Plain', 12)$$,
  'a coach can still insert a player without a source_ref');
select throws_ok(
  $$select public.team_source_state('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1')$$,
  '42501', null, 'a coach cannot read the team state');
reset role;

-- anon ---------------------------------------------------------------------------------------
set local role anon;
select throws_ok(
  $$insert into public.players (team_id, name, sort_order, source_ref) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Anon', 13, 'p:anon')$$,
  '42501', null, 'anon cannot insert a player');
select throws_ok(
  $$select public.team_source_state('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1')$$,
  '42501', null, 'anon cannot execute team_source_state');
reset role;

-- team_source_state hardening (RR-2 S2) ------------------------------------------------------
select ok(
  (select proconfig from pg_proc where oid = 'public.team_source_state(uuid)'::regprocedure) @> array['search_path=""'],
  'team_source_state pins an empty search_path');
select is((select prosecdef from pg_proc where oid = 'public.team_source_state(uuid)'::regprocedure), false, 'team_source_state is security invoker');
select is((select provolatile from pg_proc where oid = 'public.team_source_state(uuid)'::regprocedure), 's', 'team_source_state is stable');
select is(has_function_privilege('anon', 'public.team_source_state(uuid)', 'execute'), false, 'anon cannot execute team_source_state');
select is(has_function_privilege('public', 'public.team_source_state(uuid)', 'execute'), false, 'public cannot execute team_source_state');

-- adminX reads the state ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;
select set_config('test.before', (select (select count(*) from public.players)::text || '/' || (select count(*) from public.matches)::text), true);
select is(
  (select jsonb_array_length(public.team_source_state('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') -> 'players')),
  (select count(*)::int from public.players where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  'the state lists every player of the team, archived or not');
select is(
  (select p ->> 'name' from jsonb_array_elements(public.team_source_state('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') -> 'players') p
    where p ->> 'id' = 'c0000000-0000-0000-0000-000000000001'),
  'Linked One', 'a player carries its name');
select results_eq(
  $$select m ->> 'opponent', m ->> 'match_date', (m ->> 'is_home')::boolean, (m ->> 'round')::int, m ->> 'source_ref',
           (m ->> 'archived')::boolean, (m ->> 'has_events')::boolean
      from jsonb_array_elements(public.team_source_state('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1') -> 'matches') m
     order by m ->> 'id'$$,
  $$values ('Linked Rival'::text, '2027-02-14'::text, true, 1, 'm:1:h:linked rival'::text, false, true),
           ('Manual Rival'::text, '2027-01-17'::text, false, 2, 'm:2:a:manual rival'::text, false, false),
           ('Gone Rival'::text, '2027-01-24'::text, true, 3, null::text, true, false)$$,
  'matches carry date, home flag, round, source_ref, archived and has_events');
select throws_ok(
  $$select public.team_source_state('c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3')$$,
  'P0002', null, 'an unknown team is not found');
select is(
  (select (select count(*) from public.players)::text || '/' || (select count(*) from public.matches)::text),
  current_setting('test.before'), 'reading the state changes no row');
reset role;

select * from finish();
rollback;
