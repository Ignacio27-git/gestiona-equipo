-- The profile row is created atomically with the auth user (design decision 4).
begin;
select plan(7);

select has_trigger('auth', 'users', 'on_auth_user_created', 'auth.users has the profile trigger');

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"  Coach A  "}'),
  ('22222222-2222-2222-2222-222222222222', 'plain.person@example.test', '{}'),
  ('33333333-3333-3333-3333-333333333333', 'longname@example.test', jsonb_build_object('display_name', repeat('x', 80)));

select is(
  (select display_name from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'),
  'Coach A', 'display_name comes from the metadata, trimmed');
select is(
  (select display_name from public.profiles where user_id = '22222222-2222-2222-2222-222222222222'),
  'plain.person', 'without metadata the email local part is used');
select is(
  (select char_length(display_name) from public.profiles where user_id = '33333333-3333-3333-3333-333333333333'),
  60, 'an over-long display_name is cut to 60 characters');
select is(
  (select count(*)::int from public.profiles where user_id in (
    '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333')),
  3, 'one profile per new user');
select is(
  (select count(*)::int from app_private.club_admins where user_id in (
    '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333')),
  0, 'a new user is never an admin');

select is(
  (select has_function_privilege('authenticated', 'app_private.handle_new_user()', 'execute')),
  false, 'the trigger function is not executable by API roles');

select * from finish();
rollback;
