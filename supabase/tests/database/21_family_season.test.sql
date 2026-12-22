-- family-season (ROADMAP 5.2, D-52): the anon family_calendar RPC also carries score-only season data.
-- S-FG-4/9/12/13/14, S-FL-12/13: exact key sets at every level, a fixed event-type whitelist (clock + goals + voids
-- whose chain ends in one of those), nothing from which minutes can be derived, archived matches and archived
-- non-scorers excluded, anon-only EXECUTE, definer with an empty search_path, null for any unusable hash.
begin;
select plan(32);

-- Fixtures (run as the migration owner, which bypasses RLS).
insert into public.teams (id, name, format) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Team 1', '{"playersOnField":7}'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2', '{"playersOnField":7}');
insert into public.team_family_links (team_id, token_hash) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', repeat('a', 64)),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', repeat('b', 64));

-- Kits: two active (the numbers show in creation order) and one archived (its numbers never show).
insert into public.kits (id, team_id, name, archived_at, created_at) values
  ('c0000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Home', null, '2026-01-01'),
  ('c0000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Away', null, '2026-01-02'),
  ('c0000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Old', now(), '2026-01-03');
-- Active squad: Ana (sort 0) and Beto (sort 1). Archived: Quique and Aitor score; Rita scores only in an archived
-- match; Sofia never scores. Team 2 has its own player that must never leak into Team 1's document.
insert into public.players (id, team_id, name, sort_order, archived_at) values
  ('10000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Ana', 0, null),
  ('10000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Beto', 1, null),
  ('10000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Quique', 2, now()),
  ('10000000-0000-0000-0000-000000000004', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Aitor', 3, now()),
  ('10000000-0000-0000-0000-000000000005', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Rita', 4, now()),
  ('10000000-0000-0000-0000-000000000006', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Sofia', 5, now()),
  ('20000000-0000-0000-0000-000000000001', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Other Player', 0, null);
insert into public.player_kit_numbers (team_id, player_id, kit_id, number) values
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 10),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 7),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', 99),
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '10000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 5);

-- M1 (finished in reality, full of every event type), M2 (unfinished, only goals and a lineup), M3 (archived).
insert into public.matches (id, team_id, opponent, is_home, match_date, kickoff_at, round, competition, format, archived_at) values
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Finished FC', true, '2026-12-20', null, null, null, '{"playersOnField":7}', null),
  ('d1000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Unfinished FC', false, '2026-12-21', null, null, null, '{"playersOnField":7}', null),
  ('d1000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'Archived FC', true, '2026-12-22', null, null, null, '{"playersOnField":7}', now()),
  ('d2000000-0000-0000-0000-000000000001', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 'Team 2 Rival', true, '2026-12-20', null, null, null, '{"playersOnField":7}', null);

-- M1 events: all 15 known types, one unknown type, extra stored keys, and every void flavour.
insert into public.match_events (match_id, team_id, event_id, sequence, at, event) values
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e01', 1, 1000,
    '{"id":"e01","at":1000,"type":"lineup-set","starters":["10000000-0000-0000-0000-000000000001"],"bench":["10000000-0000-0000-0000-000000000002"]}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e02', 2, 1100,
    '{"id":"e02","at":1100,"type":"bench-player-added","playerId":"10000000-0000-0000-0000-000000000002"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e03', 3, 1200,
    '{"id":"e03","at":1200,"type":"bench-player-removed","playerId":"10000000-0000-0000-0000-000000000002"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e04', 4, 2000,
    '{"id":"e04","at":2000,"type":"period-started","secret":"hidden","playerId":"10000000-0000-0000-0000-000000000001"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e05', 5, 2100,
    '{"id":"e05","at":2100,"type":"substitution","outPlayerId":"10000000-0000-0000-0000-000000000001","inPlayerId":"10000000-0000-0000-0000-000000000002"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e06', 6, 2200,
    '{"id":"e06","at":2200,"type":"late-substitution","outPlayerId":"10000000-0000-0000-0000-000000000001","inPlayerId":"10000000-0000-0000-0000-000000000002","minute":{"period":1,"minute":4}}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e07', 7, 2300,
    '{"id":"e07","at":2300,"type":"formation-changed","formationId":"f-1","slots":[]}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e08', 8, 2400,
    '{"id":"e08","at":2400,"type":"positions-swapped","firstPlayerId":"10000000-0000-0000-0000-000000000001","secondPlayerId":"10000000-0000-0000-0000-000000000002"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e09', 9, 2500,
    '{"id":"e09","at":2500,"type":"player-moved","playerId":"10000000-0000-0000-0000-000000000001","slotId":"s-1"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e10', 10, 3000,
    '{"id":"e10","at":3000,"type":"clock-paused"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e11', 11, 3500,
    '{"id":"e11","at":3500,"type":"clock-resumed"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e12', 12, 3600,
    '{"id":"e12","at":3600,"type":"goal-scored","scorer":"10000000-0000-0000-0000-000000000001","minute":{"period":1,"minute":3,"note":"x"},"note":"hidden"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e13', 13, 3700,
    '{"id":"e13","at":3700,"type":"goal-scored","scorer":null,"opponentOwnGoal":true}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e14', 14, 3800,
    '{"id":"e14","at":3800,"type":"opponent-goal-scored","minute":{"period":1,"minute":5}}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e15', 15, 3900,
    '{"id":"e15","at":3900,"type":"void","targetId":"e12"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e16', 16, 4000,
    '{"id":"e16","at":4000,"type":"void","targetId":"e05"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e17', 17, 4100,
    '{"id":"e17","at":4100,"type":"void","targetId":"e15"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e18', 18, 4200,
    '{"id":"e18","at":4200,"type":"void","targetId":"e16"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e19', 19, 4300,
    '{"id":"e19","at":4300,"type":"mystery-event","payload":"hidden"}'),
  ('d1000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'e20', 20, 5000,
    '{"id":"e20","at":5000,"type":"period-ended"}'),
-- M2 (unfinished): events are still returned (the finished filter is in TypeScript); archived players score.
  ('d1000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 's1', 1, 100,
    '{"id":"s1","at":100,"type":"lineup-set","starters":[],"bench":[]}'),
  ('d1000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 's2', 2, 200,
    '{"id":"s2","at":200,"type":"period-started"}'),
  ('d1000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 's3', 3, 300,
    '{"id":"s3","at":300,"type":"goal-scored","scorer":"10000000-0000-0000-0000-000000000003"}'),
  ('d1000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 's4', 4, 400,
    '{"id":"s4","at":400,"type":"goal-scored","scorer":"10000000-0000-0000-0000-000000000004"}'),
-- M3 (archived): a goal by Rita and a period start; nothing of it may surface.
  ('d1000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'x1', 1, 100,
    '{"id":"x1","at":100,"type":"period-started"}'),
  ('d1000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'x2', 2, 200,
    '{"id":"x2","at":200,"type":"goal-scored","scorer":"10000000-0000-0000-0000-000000000005"}'),
-- Team 2: its own match and event.
  ('d2000000-0000-0000-0000-000000000001', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', 't1', 1, 100,
    '{"id":"t1","at":100,"type":"period-started"}');
insert into public.match_guests (id, team_id, match_id, name, shirt_number, created_at) values
  ('90000000-0000-0000-0000-000000000002', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-0000-0000-000000000001', 'Zed', 9, '2026-12-20 10:05'),
  ('90000000-0000-0000-0000-000000000001', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-0000-0000-000000000001', 'Leo', 8, '2026-12-20 10:00'),
  ('90000000-0000-0000-0000-000000000003', 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'd1000000-0000-0000-0000-000000000003', 'Archived Guest', null, '2026-12-22 10:00');

set local role anon;
select set_config('request.jwt.claims', '', true);

-- Key sets at every level (FG-1, FG-2) -----------------------------------------------------------------
select is(
  (select array(select jsonb_object_keys(public.family_calendar(repeat('a', 64))) order by 1)),
  array['archived_scorers', 'matches', 'players', 'team_name'],
  'the document carries exactly the team name, matches, players and archived scorers');
select is(
  (select array(select jsonb_object_keys(public.family_calendar(repeat('a', 64)) -> 'matches' -> 0) order by 1)),
  array['competition', 'events', 'format', 'guests', 'is_home', 'kickoff_at', 'match_date', 'opponent', 'round'],
  'a match carries exactly the five 5.1 fields plus format, events and guests (no ids)');
select is(
  (select array(select distinct k from jsonb_array_elements(public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'events') r,
    jsonb_object_keys(r) k order by 1)),
  array['event', 'sequence'], 'an event row carries exactly sequence and event');
select is(
  (select array(select distinct k from jsonb_array_elements(public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'events') r,
    jsonb_object_keys(r -> 'event') k order by 1)),
  array['at', 'id', 'minute', 'opponentOwnGoal', 'scorer', 'targetId', 'type'],
  'an event carries only id, at, type, scorer, opponentOwnGoal, minute and targetId');
select is(
  (select array(select jsonb_object_keys(public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'guests' -> 0) order by 1)),
  array['id', 'name'], 'a guest carries exactly id and name (no shirt number, no match id)');
select is(
  (select array(select jsonb_object_keys(public.family_calendar(repeat('a', 64)) -> 'players' -> 0) order by 1)),
  array['id', 'name', 'numbers'], 'a player carries exactly id, name and numbers');
select is(
  (select array(select jsonb_object_keys(public.family_calendar(repeat('a', 64)) -> 'archived_scorers' -> 0) order by 1)),
  array['id', 'name', 'numbers'], 'an archived scorer carries exactly id, name and numbers');

-- The returned events: whitelist, rebuilt key by key, void chains (FG-1, FG-2, S-FG-12) -------------------------
select is(
  public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'events',
  '[
    {"sequence":4,"event":{"id":"e04","at":2000,"type":"period-started"}},
    {"sequence":10,"event":{"id":"e10","at":3000,"type":"clock-paused"}},
    {"sequence":11,"event":{"id":"e11","at":3500,"type":"clock-resumed"}},
    {"sequence":12,"event":{"id":"e12","at":3600,"type":"goal-scored","scorer":"10000000-0000-0000-0000-000000000001","minute":{"period":1,"minute":3}}},
    {"sequence":13,"event":{"id":"e13","at":3700,"type":"goal-scored","opponentOwnGoal":true}},
    {"sequence":14,"event":{"id":"e14","at":3800,"type":"opponent-goal-scored","minute":{"period":1,"minute":5}}},
    {"sequence":15,"event":{"id":"e15","at":3900,"type":"void","targetId":"e12"}},
    {"sequence":17,"event":{"id":"e17","at":4100,"type":"void","targetId":"e15"}},
    {"sequence":20,"event":{"id":"e20","at":5000,"type":"period-ended"}}
  ]'::jsonb,
  'events are rebuilt key by key (extra stored keys dropped, nulls stripped), in sequence order');
select is(
  (select array(select distinct r -> 'event' ->> 'type' from jsonb_array_elements(public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'events') r order by 1)),
  array['clock-paused', 'clock-resumed', 'goal-scored', 'opponent-goal-scored', 'period-ended', 'period-started', 'void'],
  'the returned types are exactly the whitelist, out of all 15 types plus an unknown one');
select is(
  (select array(select r -> 'event' ->> 'id' from jsonb_array_elements(public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'events') r
    where r -> 'event' ->> 'type' = 'void' order by r ->> 'sequence')),
  array['e15', 'e17'], 'voids of goals and of voids of goals are in; voids of substitutions and of those voids are out');
select is(
  (select position('substitution' in public.family_calendar(repeat('a', 64))::text)
    + position('lineup' in public.family_calendar(repeat('a', 64))::text)
    + position('mystery' in public.family_calendar(repeat('a', 64))::text)
    + position('hidden' in public.family_calendar(repeat('a', 64))::text)
    + position('bench' in public.family_calendar(repeat('a', 64))::text)),
  0, 'no lineup, bench, substitution, unknown-type or stored extra data appears anywhere in the text');

-- Matches, unfinished events, guests (FG-1, S-FG-4) -----------------------------------------------------------
select is(
  (select array(select m ->> 'opponent' from jsonb_array_elements(public.family_calendar(repeat('a', 64)) -> 'matches') m)),
  array['Finished FC', 'Unfinished FC'], 'the archived match is excluded and the other team match never shows');
select is(
  (select array(select r -> 'event' ->> 'id' from jsonb_array_elements(public.family_calendar(repeat('a', 64)) -> 'matches' -> 1 -> 'events') r)),
  array['s2', 's3', 's4'], 'an unfinished match returns its whitelisted events only (the lineup is out)');
select is(
  public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'format',
  '{"playersOnField":7}'::jsonb, 'the match format is returned as stored');
select is(
  public.family_calendar(repeat('a', 64)) -> 'matches' -> 0 -> 'guests',
  '[{"id":"90000000-0000-0000-0000-000000000001","name":"Leo"},{"id":"90000000-0000-0000-0000-000000000002","name":"Zed"}]'::jsonb,
  'guests of the match by creation time; guests of an archived match never show');
select is(
  public.family_calendar(repeat('a', 64)) -> 'matches' -> 1 -> 'guests', '[]'::jsonb,
  'a match without guests carries an empty guests array');

-- Players and archived scorers (FG-3, S-FG-9) --------------------------------------------------------------------
select is(
  public.family_calendar(repeat('a', 64)) -> 'players',
  '[{"id":"10000000-0000-0000-0000-000000000001","name":"Ana","numbers":[7,10]},
    {"id":"10000000-0000-0000-0000-000000000002","name":"Beto","numbers":[]}]'::jsonb,
  'the active squad in manual order with the numbers of its active kits only, in kit creation order');
select is(
  public.family_calendar(repeat('a', 64)) -> 'archived_scorers',
  '[{"id":"10000000-0000-0000-0000-000000000004","name":"Aitor","numbers":[]},
    {"id":"10000000-0000-0000-0000-000000000003","name":"Quique","numbers":[5]}]'::jsonb,
  'archived scorers of returned goals only, alphabetical');
select is(
  (select position('Rita' in public.family_calendar(repeat('a', 64))::text) + position('Sofia' in public.family_calendar(repeat('a', 64))::text)
    + position('Other' in public.family_calendar(repeat('a', 64))::text)),
  0, 'an archived non-scorer, a scorer of an archived match and another team data never appear');
select is(
  public.family_calendar(repeat('b', 64)) -> 'players',
  '[{"id":"20000000-0000-0000-0000-000000000001","name":"Other Player","numbers":[]}]'::jsonb,
  'another team link returns that team own squad');
select is(
  public.family_calendar(repeat('b', 64)) -> 'archived_scorers', '[]'::jsonb,
  'a team without archived scorers carries an empty array');

-- Null for any unusable hash (FG-1, S-FG-14) ---------------------------------------------------------------------
select is(public.family_calendar(repeat('c', 64)), null::jsonb, 'an unknown hash returns null');
select is(public.family_calendar('abc'), null::jsonb, 'a malformed hash returns null');
select is(public.family_calendar(upper(repeat('a', 64))), null::jsonb, 'an uppercase hash returns null');
select is(public.family_calendar(null), null::jsonb, 'a null hash returns null');
reset role;

delete from public.team_family_links where team_id = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1';
set local role anon;
select is(public.family_calendar(repeat('a', 64)), null::jsonb, 'a revoked hash returns null (S-FL-13)');
reset role;

-- Grants and hardening (S-FG-13, S-FL-12) -------------------------------------------------------------------------
select is(
  (select prosecdef from pg_proc where oid = 'public.family_calendar(text)'::regprocedure),
  true, 'family_calendar is security definer');
select ok(
  (select proconfig from pg_proc where oid = 'public.family_calendar(text)'::regprocedure) @> array['search_path=""'],
  'family_calendar pins an empty search_path');
select is(has_function_privilege('anon', 'public.family_calendar(text)', 'execute'), true, 'anon can execute family_calendar');
select is(
  (select has_function_privilege('authenticated', 'public.family_calendar(text)', 'execute')
    or exists (select 1 from pg_proc p, aclexplode(p.proacl) a where p.oid = 'public.family_calendar(text)'::regprocedure and a.grantee = 0)),
  false, 'neither authenticated nor PUBLIC can execute family_calendar');
select is(
  (select array(select p.oid::regprocedure::text from pg_proc p
    where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') order by 1)),
  array['family_calendar(text)'], 'EXECUTE for anon is exactly family_calendar(text)');
select is(
  (select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'PUBLIC')),
  0, 'anon and PUBLIC hold no table grants in public');

select * from finish();
rollback;
