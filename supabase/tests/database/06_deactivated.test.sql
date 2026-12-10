-- AS-8 (database part): a deactivated account is denied everywhere, even with a still-valid JWT.
begin;
select plan(11);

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
insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('66666666-6666-6666-6666-666666666666', 'adminb@example.test', '{"display_name":"Admin B"}', now() + interval '100 years'),
  ('77777777-7777-7777-7777-777777777777', 'coache@example.test', '{"display_name":"Coach E"}', now() - interval '1 day');
insert into app_private.club_admins (user_id) values ('66666666-6666-6666-6666-666666666666');
insert into public.memberships (team_id, user_id) values ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', '77777777-7777-7777-7777-777777777777');

select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.teams), 0, 'banned coachD sees no teams despite the membership');
select is((select count(*)::int from public.memberships), 0, 'banned coachD sees no memberships, not even their own');
select is((select count(*)::int from public.profiles), 0, 'banned coachD sees no profile');
select is((select app_rls.is_active()), false, 'is_active() is false for a banned user');
select is((select app_rls.is_team_member('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1')), false, 'is_team_member() is false for a banned member');

select set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}', true);
set local role authenticated;

select is((select public.is_club_admin()), false, 'a banned admin is not an admin');
select is((select count(*)::int from public.teams), 0, 'a banned admin sees no teams');
select throws_ok(
  $$insert into public.teams (name, format) values ('x', '{}'::jsonb)$$,
  '42501', null, 'a banned admin cannot create a team');

select set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777","role":"authenticated"}', true);
set local role authenticated;

select results_eq('select id from public.teams', array['b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'::uuid], 'an expired ban no longer blocks coachE');
select is((select app_rls.is_active()), true, 'is_active() is true once the ban has expired');

reset role;
select is((select count(*)::int from public.memberships where user_id = '55555555-5555-5555-5555-555555555555'), 1, 'the banned coachD membership is kept (data is not deleted)');

select * from finish();
rollback;
