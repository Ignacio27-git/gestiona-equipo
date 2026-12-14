-- Squad RPCs run as the caller (security invoker): create_team, save_player, reorder_players, archive_kit.
begin;
select plan(20);

-- coachA: member of T1. coachB: member of T2. adminX: admin only.
insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}', null),
  ('22222222-2222-2222-2222-222222222222', 'coachb@example.test', '{"display_name":"Coach B"}', null),
  ('33333333-3333-3333-3333-333333333333', 'adminx@example.test', '{"display_name":"Admin X"}', null);
insert into app_private.club_admins (user_id) values ('33333333-3333-3333-3333-333333333333');
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":7}');
insert into public.memberships (team_id, user_id) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '11111111-1111-1111-1111-111111111111'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', '22222222-2222-2222-2222-222222222222');
insert into public.kits (id, team_id, name, archived_at) values
  ('c1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Home', null),
  ('c2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Home', null),
  ('c3000000-0000-4000-8000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Retro', now());
insert into public.players (id, team_id, name, sort_order, archived_at) values
  ('d1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Lucia', 0, null),
  ('d2000000-0000-4000-8000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Marta', 1, null),
  ('d3000000-0000-4000-8000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Rosa', 2, now());
insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 7),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000003', 9);

-- anon ---------------------------------------------------------------------------------------
set local role anon;
select throws_ok($$select public.create_team('Nope', '{}'::jsonb, 'Home')$$, '42501', null, 'anon cannot execute create_team');
reset role;

-- adminX -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select lives_ok($$select public.create_team('New FC', '{"playersOnField":7}'::jsonb, 'Home')$$, 'adminX creates a team with its first kit');
select is(
  (select count(*)::int from public.kits k join public.teams t on t.id = k.team_id where t.name = 'New FC' and k.name = 'Home'),
  1, 'the team and its kit exist together');
select throws_ok($$select public.create_team('Broken FC', '{"playersOnField":7}'::jsonb, '  ')$$, '23514', null, 'a blank kit name is rejected');
select is((select count(*)::int from public.teams where name = 'Broken FC'), 0, 'a failed kit insert leaves no team behind');
reset role;

-- coachA -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select throws_ok($$select public.create_team('Coach FC', '{"playersOnField":7}'::jsonb, 'Home')$$, '42501', null, 'a coach cannot create a team');

select set_config('test.pid', public.save_player(
  'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', null, 'Ana', 'MID', '{"c1000000-0000-4000-8000-000000000001": 5}'::jsonb)::text, true);
select is(
  (select sort_order from public.players where id = current_setting('test.pid')::uuid), 3,
  'a new player is appended after the highest sort_order');
select is(
  (select number::int from public.player_kit_numbers where player_id = current_setting('test.pid')::uuid), 5,
  'the number is stored with the player');
select throws_ok(
  $$select public.save_player('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', null, 'Eva', null, '{"c3000000-0000-4000-8000-000000000003": 4}'::jsonb)$$,
  '22023', null, 'save_player rejects an archived kit');
select throws_ok(
  $$select public.save_player('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', null, 'Eva', null, '{"c2000000-0000-4000-8000-000000000002": 4}'::jsonb)$$,
  '22023', null, 'save_player rejects a kit of another team');
select is(
  (select count(*)::int from public.players where name = 'Eva'), 0, 'a rejected save leaves no player behind');

select lives_ok(
  $$select public.save_player('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'Lucia B', null, '{}'::jsonb)$$,
  'save_player updates an existing player');
select results_eq(
  $$select p.name, p.position, (select count(*)::int from public.player_kit_numbers n where n.player_id = p.id) from public.players p where p.id = 'd1000000-0000-4000-8000-000000000001'$$,
  $$values ('Lucia B'::text, null::text, 1)$$,
  'the update clears the active-kit number and keeps the archived-kit one');

select lives_ok(
  format($$select public.reorder_players('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', array[%L, 'd2000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001']::uuid[])$$, current_setting('test.pid')),
  'reorder_players accepts the active players of the team');
select results_eq(
  $$select sort_order from public.players where archived_at is null order by sort_order, name$$,
  array[0, 1, 2], 'the active players are renumbered 0..n-1');
select throws_ok(
  $$select public.reorder_players('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', array['d2000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']::uuid[])$$,
  'P0002', null, 'reorder_players rejects an unknown player');

select lives_ok(
  $$select public.save_player('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd9000000-0000-4000-8000-000000000009', 'Client Id', null, '{}'::jsonb)$$,
  'save_player inserts a new player under the id given by the caller');

select throws_ok(
  $$select public.archive_kit('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'c1000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'archive_kit refuses the last active kit');
insert into public.kits (id, team_id, name) values ('c5000000-0000-4000-8000-000000000005', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Away');
select lives_ok(
  $$select public.archive_kit('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'c1000000-0000-4000-8000-000000000001')$$,
  'archive_kit archives a kit while another stays active');
select throws_ok(
  $$select public.archive_kit('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$$,
  'P0002', null, 'archive_kit rejects an unknown kit');
reset role;

select * from finish();
rollback;
