-- S-TSP-1, 7, 8, 9: squad tables keep RLS on, enforce their checks, and never link rows across teams.
begin;
select plan(14);

insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":7}');
insert into public.kits (id, team_id, name) values
  ('c1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Home'),
  ('c2000000-0000-4000-8000-000000000002', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Home');
insert into public.players (id, team_id, name, sort_order) values
  ('d1000000-0000-4000-8000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Lucia', 0),
  ('d1000000-0000-4000-8000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Marta', 1);

select is((select relrowsecurity from pg_class where oid = 'public.kits'::regclass), true, 'RLS is on for kits');
select is((select relrowsecurity from pg_class where oid = 'public.players'::regclass), true, 'RLS is on for players');
select is((select relrowsecurity from pg_class where oid = 'public.player_kit_numbers'::regclass), true, 'RLS is on for player_kit_numbers');

select throws_ok(
  $$insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 0)$$,
  '23514', null, 'number 0 is rejected');
select throws_ok(
  $$insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 100)$$,
  '23514', null, 'number 100 is rejected');
select throws_ok(
  $$insert into public.players (team_id, name, position, sort_order) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Ana', 'ST', 2)$$,
  '23514', null, 'position ST is rejected');
select lives_ok(
  $$insert into public.players (team_id, name, position, sort_order) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Ana', 'GK', 2), ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Eva', null, 3)$$,
  'a valid position and no position are accepted');
select throws_ok(
  $$insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000002', 5)$$,
  '23503', null, 'a number cannot link a player of one team to a kit of another');
select lives_ok(
  $$insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 9),
    ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000001', 9)$$,
  'two players may share a number in one kit');
select throws_ok(
  $$insert into public.kits (team_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', ' home ')$$,
  '23505', null, 'an active kit name is unique per team, case-insensitively and trimmed');
select lives_ok(
  $$insert into public.kits (team_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Away')$$,
  'a different name in the same team is accepted');
select throws_ok(
  $$insert into public.kits (team_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '   ')$$,
  '23514', null, 'a blank kit name is rejected');
select throws_ok(
  $$insert into public.players (team_id, name, sort_order) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Neg', -1)$$,
  '23514', null, 'a negative sort_order is rejected');

update public.kits set archived_at = now() where id = 'c1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$insert into public.kits (team_id, name) values ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Home')$$,
  'the name of an archived kit can be reused');

select * from finish();
rollback;
