-- Admin directory: only an active club admin can learn who the admins are (used to protect them from
-- password resets and deactivation). Everyone else gets an empty list; anon cannot call it at all.
begin;
select plan(11);

-- adminX and adminC are admins; adminZ is an admin that was deactivated; coachA is a plain coach.
insert into auth.users (id, email, raw_user_meta_data, banned_until) values
  ('11111111-1111-1111-1111-111111111111', 'coacha@example.test', '{"display_name":"Coach A"}', null),
  ('33333333-3333-3333-3333-333333333333', 'adminx@example.test', '{"display_name":"Admin X"}', null),
  ('44444444-4444-4444-4444-444444444444', 'adminc@example.test', '{"display_name":"Admin C"}', null),
  ('66666666-6666-6666-6666-666666666666', 'adminz@example.test', '{"display_name":"Admin Z"}', now() + interval '100 years');
insert into app_private.club_admins (user_id) values
  ('33333333-3333-3333-3333-333333333333'),
  ('44444444-4444-4444-4444-444444444444'),
  ('66666666-6666-6666-6666-666666666666');

set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok('select * from public.club_admin_ids()', '42501', null, 'anon cannot list the admins');
reset role;

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select count(*)::int from public.club_admin_ids() as t(id)
    where id in ('33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444', '66666666-6666-6666-6666-666666666666')),
  3, 'adminX learns every admin id, including the deactivated one');
select is(
  (select count(*)::int from public.club_admin_ids() as t(id) where id = '11111111-1111-1111-1111-111111111111'),
  0, 'a plain coach is not in the admin list');
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.club_admin_ids()), 0, 'coachA gets an empty list');
reset role;

select set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.club_admin_ids()), 0, 'a deactivated admin gets an empty list');
reset role;

select set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.club_admin_ids()), 0, 'an unknown user gets an empty list');
reset role;

select is(
  (select prosecdef from pg_proc where oid = 'public.club_admin_ids()'::regprocedure),
  false, 'the public wrapper is security invoker');
select is(
  (select has_function_privilege('anon', 'public.club_admin_ids()', 'execute')),
  false, 'anon cannot execute the public wrapper');
select is(
  (select has_function_privilege('authenticated', 'public.club_admin_ids()', 'execute')),
  true, 'authenticated can execute the public wrapper');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app_rls' and p.proname = 'club_admin_ids' and p.prosecdef and 'search_path=""' = any (p.proconfig)),
  1, 'the app_rls helper is security definer with an empty search_path');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app_rls' and p.proname = 'club_admin_ids'
      and (has_function_privilege('anon', p.oid, 'execute') or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0))),
  0, 'neither anon nor PUBLIC can execute the app_rls helper');

select * from finish();
rollback;
