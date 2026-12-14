-- S-TSP-2..6: squad access by role. Members and admins read and write; nobody hard-deletes kits or players.
begin;
select plan(25);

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
insert into public.kits (id, team_id, name, archived_at) values
  ('c1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Home', null),
  ('c2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Home', null),
  ('c3000000-0000-4000-8000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Retro', now()),
  ('c4000000-0000-4000-8000-000000000004', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Away', now());
insert into public.players (id, team_id, name, sort_order, archived_at) values
  ('d1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Lucia', 0, null),
  ('d2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Rosa', 0, null),
  ('d3000000-0000-4000-8000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Marta', 1, now());
insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 7),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'd2000000-0000-4000-8000-000000000002', 'c2000000-0000-4000-8000-000000000002', 4);

-- anon -------------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.kits$$, '42501', null, 'anon cannot read kits');
select throws_ok(
  $$insert into public.players (team_id, name, sort_order) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Ana', 5)$$,
  '42501', null, 'anon cannot write players');
reset role;

-- coachA (member of T1) --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$insert into public.kits (team_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Away')$$,
  'coachA can add a kit to T1');
select lives_ok(
  $$insert into public.players (id, team_id, name, sort_order) values ('d4000000-0000-4000-8000-000000000004', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Ana', 2)$$,
  'coachA can add a player to T1');
select lives_ok(
  $$insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd4000000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-000000000001', 7)$$,
  'coachA can set a number in T1');
select is((select count(*)::int from public.kits), 4, 'coachA sees the kits of T1 only (archived included)');
select is(
  (select count(*)::int from public.kits where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2')
  + (select count(*)::int from public.players where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2')
  + (select count(*)::int from public.player_kit_numbers where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'),
  0, 'coachA sees no row of T2');
select throws_ok(
  $$insert into public.kits (team_id, name) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Away')$$,
  '42501', null, 'coachA cannot add a kit to T2');
select throws_ok(
  $$insert into public.players (team_id, name, sort_order) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Ana', 5)$$,
  '42501', null, 'coachA cannot add a player to T2');
select results_eq(
  $$with u as (update public.players set name = 'Hacked' where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' returning 1) select count(*)::int from u$$,
  array[0], 'coachA cannot update players of T2');
select throws_ok($$delete from public.kits where id = 'c1000000-0000-4000-8000-000000000001'$$, '42501', null, 'coachA cannot delete a kit');
select throws_ok($$delete from public.players where id = 'd1000000-0000-4000-8000-000000000001'$$, '42501', null, 'coachA cannot delete a player');
select results_eq(
  $$with d as (delete from public.player_kit_numbers where player_id = 'd1000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from d$$,
  array[1], 'coachA can clear a number of T1');
select results_eq(
  $$with u as (update public.players set archived_at = null where id = 'd3000000-0000-4000-8000-000000000003' returning 1) select count(*)::int from u$$,
  array[1], 'coachA can restore an archived player');
select results_eq(
  $$with u as (update public.kits set archived_at = null where id = 'c3000000-0000-4000-8000-000000000003' returning 1) select count(*)::int from u$$,
  array[1], 'coachA can restore an archived kit');
select throws_ok(
  $$update public.kits set archived_at = null where id = 'c4000000-0000-4000-8000-000000000004'$$,
  '23505', null, 'restoring a kit whose name is now taken by an active kit fails');
select throws_ok(
  $$update public.kits set team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2' where id = 'c1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'a kit cannot be moved to another team');
reset role;

-- coachB (member of T2) --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::int from public.kits where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1')
  + (select count(*)::int from public.players where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1'),
  0, 'coachB sees no kit or player of T1');
select results_eq(
  $$with u as (update public.players set archived_at = now() where id = 'd1000000-0000-4000-8000-000000000001' returning 1) select count(*)::int from u$$,
  array[0], 'coachB cannot archive a player of T1');
reset role;

-- adminX (admin, no memberships) -----------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is(
  (select count(*)::int from public.kits where team_id in ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2')),
  5, 'adminX sees the kits of every team');
select lives_ok(
  $$insert into public.kits (team_id, name) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Away')$$,
  'adminX can add a kit to T2');
select lives_ok(
  $$insert into public.players (team_id, name, sort_order) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Eva', 1)$$,
  'adminX can add a player to T2');
select throws_ok($$delete from public.kits where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'$$, '42501', null, 'adminX cannot delete kits');
select throws_ok($$delete from public.players where team_id = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'$$, '42501', null, 'adminX cannot delete players');
reset role;

-- coachD (deactivated member of T1) --------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.kits) + (select count(*)::int from public.players), 0, 'a deactivated coach sees no squad data');
reset role;

select * from finish();
rollback;
