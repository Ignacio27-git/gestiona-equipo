-- rfaf-refresh (ROADMAP 3.3): source_ref columns, write guard, team_source_state read RPC (part A) and the
-- shared per-row decision of import_team_from_source (part B).
begin;
select plan(84);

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

-- Roles that never write a source_ref (the service role seeds data) are not affected by the guard.
set local role service_role;
select lives_ok(
  $$insert into public.players (team_id, name, sort_order) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Seeded', 14)$$,
  'the service role can still insert a player without a source_ref');
select lives_ok(
  $$insert into public.matches (team_id, opponent, is_home, match_date, format) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Seeded', true, '2027-03-03', '{"playersOnField":7}')$$,
  'the service role can still insert a match without a source_ref');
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

-- Part B: the shared per-row decision of import_team_from_source (RR-4..RR-7, RR-9..RR-11, RR-14, RI-3) -------
insert into public.teams (id, name, format) values
  ('e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Team Decision', '{"playersOnField":7}'),
  ('f6f6f6f6-f6f6-f6f6-f6f6-f6f6f6f6f6f6', 'Team Rollback', '{"playersOnField":7}'),
  ('a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a7a7a7', 'Team Fresh', '{"playersOnField":9}');

select is(
  (select prosecdef from pg_proc where oid = 'public.import_team_from_source(uuid, jsonb, jsonb)'::regprocedure),
  false, 'the replaced import RPC is still security invoker');
select ok(
  (select prosrc ilike '%for update%' from pg_proc where oid = 'public.import_team_from_source(uuid, jsonb, jsonb)'::regprocedure),
  'the import RPC locks the team row FOR UPDATE (RR-11)');

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

insert into public.players (id, team_id, name, sort_order, source_ref, archived_at) values
  ('f0000000-0000-0000-0000-000000000001', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Renamed By Coach', 0, 'p:orig name', null),
  ('f0000000-0000-0000-0000-000000000002', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Unlinked Solo', 1, null, null),
  ('f0000000-0000-0000-0000-000000000003', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Dup Twin', 2, null, null),
  ('f0000000-0000-0000-0000-000000000004', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'dup  twin', 3, null, null),
  ('f0000000-0000-0000-0000-000000000005', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Archived Only', 4, null, now()),
  ('f0000000-0000-0000-0000-000000000006', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Conflict Holder', 5, 'p:old conflict', null),
  ('f0000000-0000-0000-0000-000000000007', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'conflict holder', 6, null, null),
  ('f0000000-0000-0000-0000-000000000008', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Archived Diff', 7, 'p:archived old', now()),
  ('f0000000-0000-0000-0000-000000000009', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Null Dup', 8, null, null);
insert into public.matches (id, team_id, opponent, is_home, match_date, round, format, source_ref, archived_at, competition) values
  ('f1000000-0000-0000-0000-000000000001', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Re Dated', true, '2027-05-01', 1, '{"playersOnField":7}', 'm:1:h:re dated', null, 'Liga'),
  ('f1000000-0000-0000-0000-000000000002', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Unlinked Match', true, '2027-05-08', 2, '{"playersOnField":7}', null, null, 'Copa'),
  ('f1000000-0000-0000-0000-000000000003', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Twin Match', true, '2027-05-15', 3, '{"playersOnField":7}', null, null, null),
  ('f1000000-0000-0000-0000-000000000004', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'twin  match', true, '2027-05-15', 3, '{"playersOnField":7}', null, null, null),
  ('f1000000-0000-0000-0000-000000000005', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Archived Match', true, '2027-05-22', 4, '{"playersOnField":7}', null, now(), null),
  ('f1000000-0000-0000-0000-000000000006', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Conflict Match', true, '2027-05-29', 5, '{"playersOnField":7}', 'm:5:h:conflict match', null, null),
  ('f1000000-0000-0000-0000-000000000007', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'conflict match', true, '2027-05-29', 5, '{"playersOnField":7}', null, null, null),
  ('f1000000-0000-0000-0000-000000000008', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Archived Diff M', true, '2027-06-05', 6, '{"playersOnField":7}', 'm:6:h:archived diff m', now(), null),
  ('f1000000-0000-0000-0000-000000000009', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'Null Round Dup', true, '2027-06-12', null, '{"playersOnField":7}', null, null, null);
reset role;
insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
  ('f1000000-0000-0000-0000-000000000001', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'e1', 1, 1000, '{"id":"e1","type":"x"}'),
  ('f1000000-0000-0000-0000-000000000002', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'e2', 1, 2000, '{"id":"e2","type":"x"}'),
  ('f1000000-0000-0000-0000-000000000002', 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', 'e3', 2, 3000, '{"id":"e3","type":"x"}');

set local role authenticated;
-- Snapshot of every column except source_ref and the updated_at that the trigger bumps on any update (RR-4, RR-6).
select set_config('test.players_before',
  (select md5(jsonb_agg(to_jsonb(p) - 'source_ref' - 'updated_at' order by p.id)::text) from public.players p where p.team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5'), true);
select set_config('test.matches_before',
  (select md5(jsonb_agg(to_jsonb(m) - 'source_ref' - 'updated_at' order by m.id)::text) from public.matches m where m.team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5'), true);
select set_config('test.events_before',
  (select md5(jsonb_agg(to_jsonb(e) order by e.event_id)::text) from public.match_events e where e.team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5'), true);

select set_config('test.decision1', public.import_team_from_source(
  'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5',
  '[{"name":"Orig Name","source_ref":"p:orig name"},
    {"name":"unlinked  solo","source_ref":"p:unlinked solo"},
    {"name":"Dup Twin","source_ref":"p:dup twin"},
    {"name":"ARCHIVED ONLY","source_ref":"p:archived only"},
    {"name":"Conflict Holder","source_ref":"p:new conflict"},
    {"name":"Archived Diff","source_ref":"p:new archived"},
    {"name":"Null Dup"},
    {"name":"Fresh Player","source_ref":"p:fresh player"},
    {"name":"fresh player","source_ref":"p:fresh player"},
    {"name":"Null Fresh"},
    {"name":"null  fresh"},
    {"name":"Other Fresh","source_ref":"p:other fresh"}]'::jsonb,
  '[{"opponent":"Re Dated","is_home":true,"match_date":"2027-04-01","round":1,"source_ref":"m:1:h:re dated"},
    {"opponent":"Unlinked Match","is_home":true,"match_date":"2027-05-08","round":2,"source_ref":"m:2:h:unlinked match"},
    {"opponent":"Twin Match","is_home":true,"match_date":"2027-05-15","round":3,"source_ref":"m:3:h:twin match"},
    {"opponent":"Archived Match","is_home":true,"match_date":"2027-05-22","round":4,"source_ref":"m:4:h:archived match"},
    {"opponent":"Conflict Match","is_home":true,"match_date":"2027-05-29","round":9,"source_ref":"m:9:h:conflict match"},
    {"opponent":"Archived Diff M","is_home":true,"match_date":"2027-06-05","round":7,"source_ref":"m:7:h:archived diff m"},
    {"opponent":"Null Round Dup","is_home":true,"match_date":"2027-06-12","round":null},
    {"opponent":"Fresh Match","is_home":true,"match_date":"2027-07-01","round":10,"source_ref":"m:10:h:fresh match"},
    {"opponent":"Fresh Match","is_home":true,"match_date":"2027-07-08","round":10,"source_ref":"m:10:h:fresh match"},
    {"opponent":"Null Round Fresh","is_home":true,"match_date":"2027-07-15","round":null},
    {"opponent":"null  round  fresh","is_home":true,"match_date":"2027-07-15","round":null}]'::jsonb
)::text, true);

select is(
  current_setting('test.decision1')::jsonb,
  '{"players_added":3,"players_linked":1,"players_skipped":8,"matches_added":2,"matches_linked":1,"matches_skipped":8}'::jsonb,
  'counts: added, linked and skipped = incoming - added - linked');

-- Players, step by step.
select is((select name from public.players where id = 'f0000000-0000-0000-0000-000000000001'), 'Renamed By Coach', 'step 1: a renamed, linked player is skipped and the coach rename stays');
select is((select source_ref from public.players where id = 'f0000000-0000-0000-0000-000000000002'), 'p:unlinked solo', 'step 3: a single active unlinked player is linked');
select is(
  (select count(*)::int from public.players where id in ('f0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000004') and source_ref is null),
  2, 'step 3: two active unlinked players are ambiguous and neither is linked');
select is(
  (select count(*)::int from public.players where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and name ilike 'dup%twin'), 2, 'step 3: an ambiguity inserts nothing');
select results_eq(
  $$select archived_at is not null, source_ref from public.players where id = 'f0000000-0000-0000-0000-000000000005'$$,
  $$values (true, null::text)$$,
  'step 4: an archived-only natural key stays archived and unlinked');
select is(
  (select count(*)::int from public.players where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and name ilike 'archived only'), 1,
  'step 4: no duplicate of an archived player is inserted');
select results_eq(
  $$select source_ref from public.players where id in ('f0000000-0000-0000-0000-000000000006', 'f0000000-0000-0000-0000-000000000007') order by id$$,
  $$values ('p:old conflict'::text), (null::text)$$,
  'step 2: an active different-ref row wins over linking the unlinked candidate (precedence)');
select is(
  (select count(*)::int from public.players where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and name ilike 'conflict holder'), 2,
  'step 2: the conflict inserts nothing');
select is((select source_ref from public.players where id = 'f0000000-0000-0000-0000-000000000008'), 'p:archived old', 'an archived row with a different ref is skipped silently and unchanged');
select is(
  (select count(*)::int from public.players where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and name = 'Archived Diff'), 1,
  'an archived different-ref row is not re-added');
select is((select source_ref from public.players where id = 'f0000000-0000-0000-0000-000000000009'), null, 'a NULL-ref item that duplicates a natural key is never linked');
select is(
  (select count(*)::int from public.players where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and name = 'Null Dup'), 1,
  'a NULL-ref natural-key duplicate is skipped, not inserted');
select results_eq(
  $$select name, source_ref, sort_order from public.players
     where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and id::text not like 'f0000000%' order by sort_order$$,
  $$values ('Fresh Player'::text, 'p:fresh player'::text, 9), ('Null Fresh'::text, null::text, 10), ('Other Fresh'::text, 'p:other fresh'::text, 11)$$,
  'inserted players carry their ref (NULL without one) in payload order after the highest sort_order; in-payload duplicates are skipped');

-- Matches, step by step.
select results_eq(
  $$select match_date::text, source_ref from public.matches where id = 'f1000000-0000-0000-0000-000000000001'$$,
  $$values ('2027-05-01'::text, 'm:1:h:re dated'::text)$$,
  'step 1: a re-dated, linked match is skipped and keeps its date');
select is((select source_ref from public.matches where id = 'f1000000-0000-0000-0000-000000000002'), 'm:2:h:unlinked match', 'step 3: a single active unlinked match with events is linked');
select is(
  (select md5(jsonb_agg(to_jsonb(e) order by e.event_id)::text) from public.match_events e where e.team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5'),
  current_setting('test.events_before'), 'linking a match leaves match_events unchanged (RR-6 S1)');
select is(
  (select count(*)::int from public.matches where id in ('f1000000-0000-0000-0000-000000000003', 'f1000000-0000-0000-0000-000000000004') and source_ref is null),
  2, 'step 3: two active unlinked matches are ambiguous and neither is linked');
select results_eq(
  $$select archived_at is not null, source_ref from public.matches where id = 'f1000000-0000-0000-0000-000000000005'$$,
  $$values (true, null::text)$$,
  'step 4: an archived-only natural key stays archived and unlinked (RR-5 S3)');
select results_eq(
  $$select source_ref from public.matches where id in ('f1000000-0000-0000-0000-000000000006', 'f1000000-0000-0000-0000-000000000007') order by id$$,
  $$values ('m:5:h:conflict match'::text), (null::text)$$,
  'step 2: an active different-ref match wins over linking the unlinked candidate (RR-7 S8)');
select is((select source_ref from public.matches where id = 'f1000000-0000-0000-0000-000000000008'), 'm:6:h:archived diff m', 'an archived match with a different ref is skipped silently and unchanged');
select is((select source_ref from public.matches where id = 'f1000000-0000-0000-0000-000000000009'), null, 'a match without a round that duplicates a natural key is never linked');
select results_eq(
  $$select opponent, match_date::text, round::int, source_ref from public.matches
     where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and id::text not like 'f1000000%' order by match_date$$,
  $$values ('Fresh Match'::text, '2027-07-01'::text, 10, 'm:10:h:fresh match'::text), ('Null Round Fresh'::text, '2027-07-15'::text, null::int, null::text)$$,
  'inserted matches carry their ref (NULL without a round); in-payload duplicates are skipped');
select is(
  (select count(*)::int from public.matches
    where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and id::text not like 'f1000000%' and format = '{"playersOnField":7}'
      and kit_id is null and competition is null and kickoff_at is null and archived_at is null),
  2, 'imported matches copy the team format and have no kit, competition or kickoff (RR-14)');
select is((select count(*)::int from public.player_kit_numbers where team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5'), 0, 'no shirt numbers are created (RR-14)');

-- Nothing but source_ref changed on pre-existing rows and nothing was deleted (RR-4 S2, RR-7 S7).
select is(
  (select md5(jsonb_agg(to_jsonb(p) - 'source_ref' - 'updated_at' order by p.id)::text) from public.players p
    where p.team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and p.id::text like 'f0000000%'),
  current_setting('test.players_before'), 'every non-source_ref column of every pre-existing player is unchanged and none was deleted');
select is(
  (select md5(jsonb_agg(to_jsonb(m) - 'source_ref' - 'updated_at' order by m.id)::text) from public.matches m
    where m.team_id = 'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5' and m.id::text like 'f1000000%'),
  current_setting('test.matches_before'), 'every non-source_ref column of every pre-existing match is unchanged and none was deleted');

-- A second identical run changes nothing (RR-10, RR-11: the second call sees the first result).
select is(
  public.import_team_from_source(
    'e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5',
    '[{"name":"Orig Name","source_ref":"p:orig name"},{"name":"unlinked  solo","source_ref":"p:unlinked solo"},{"name":"Fresh Player","source_ref":"p:fresh player"},{"name":"Null Fresh"},{"name":"Other Fresh","source_ref":"p:other fresh"}]'::jsonb,
    '[{"opponent":"Unlinked Match","is_home":true,"match_date":"2027-05-08","round":2,"source_ref":"m:2:h:unlinked match"},{"opponent":"Fresh Match","is_home":true,"match_date":"2027-07-01","round":10,"source_ref":"m:10:h:fresh match"},{"opponent":"Null Round Fresh","is_home":true,"match_date":"2027-07-15","round":null}]'::jsonb),
  '{"players_added":0,"players_linked":0,"players_skipped":5,"matches_added":0,"matches_linked":0,"matches_skipped":3}'::jsonb,
  'a re-run adds and links nothing');

-- A brand new team (3.1 style, zero rows): everything is inserted with its ref (RR-17 S4).
select is(
  public.import_team_from_source(
    'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a7a7a7',
    '[{"name":"Uno","source_ref":"p:uno"},{"name":"Dos","source_ref":"p:dos"}]'::jsonb,
    '[{"opponent":"Rival","is_home":false,"match_date":"2027-08-01","round":1,"source_ref":"m:1:a:rival"}]'::jsonb),
  '{"players_added":2,"players_linked":0,"players_skipped":0,"matches_added":1,"matches_linked":0,"matches_skipped":0}'::jsonb,
  'a team without rows gets every item inserted and none linked');
select results_eq(
  $$select name, source_ref, sort_order from public.players where team_id = 'a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a7a7a7' order by sort_order$$,
  $$values ('Uno'::text, 'p:uno'::text, 0), ('Dos'::text, 'p:dos'::text, 1)$$,
  'a fresh team starts at sort_order 0 and stores refs');

-- Atomicity (RR-9 S2): a failure after inserts and links leaves neither.
insert into public.players (id, team_id, name, sort_order) values
  ('f2000000-0000-0000-0000-000000000001', 'f6f6f6f6-f6f6-f6f6-f6f6-f6f6f6f6f6f6', 'Roll Back', 0);
select throws_ok(
  $$select public.import_team_from_source('f6f6f6f6-f6f6-f6f6-f6f6-f6f6f6f6f6f6',
      '[{"name":"Roll Back","source_ref":"p:roll back"},{"name":"New Roll","source_ref":"p:new roll"}]'::jsonb,
      ('[{"opponent":"' || repeat('x', 61) || '","is_home":true,"match_date":"2027-09-09","round":1,"source_ref":"m:1:h:x"}]')::jsonb)$$,
  '23514', null, 'an over-long opponent fails the whole call');
select is((select source_ref from public.players where id = 'f2000000-0000-0000-0000-000000000001'), null, 'a failed call leaves no link behind');
select is((select count(*)::int from public.players where team_id = 'f6f6f6f6-f6f6-f6f6-f6f6-f6f6f6f6f6f6'), 1, 'a failed call leaves no addition behind');

-- Bounds (22023) -----------------------------------------------------------------------------
select throws_ok(
  $$select public.import_team_from_source('e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5',
      (select jsonb_agg(jsonb_build_object('name', 'P' || g, 'source_ref', 'p:p' || g)) from generate_series(1, 201) g), '[]'::jsonb)$$,
  '22023', null, 'more than 200 players with refs are rejected');
select lives_ok(
  $$select public.import_team_from_source('e5e5e5e5-e5e5-e5e5-e5e5-e5e5e5e5e5e5', '[]'::jsonb,
      (select jsonb_agg(jsonb_build_object('opponent', 'O' || g, 'is_home', true, 'match_date', '2027-10-01', 'round', 1, 'source_ref', 'm:1:h:o' || g)) from generate_series(1, 200) g))$$,
  'exactly 200 matches with refs are accepted');
reset role;

-- The coach cannot apply (RR-1 S2) ------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select public.import_team_from_source('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '[{"name":"Coach Link","source_ref":"p:coach link"}]'::jsonb, '[]'::jsonb)$$,
  '42501', null, 'a coach member cannot apply the import');
reset role;
select is((select count(*)::int from public.players where name = 'Coach Link'), 0, 'a denied coach apply writes nothing');

select * from finish();
rollback;
