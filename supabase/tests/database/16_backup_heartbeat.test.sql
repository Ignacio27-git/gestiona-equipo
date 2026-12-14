-- backups (ROADMAP 1.11, BK-3): the keep-alive table lives in the non-exposed app_private schema,
-- has RLS on, no policies, and no privileges for anon or authenticated.
begin;
select plan(9);

select has_table('app_private', 'backup_heartbeat', 'app_private.backup_heartbeat exists');
select is(
  (select relrowsecurity from pg_class where oid = 'app_private.backup_heartbeat'::regclass),
  true, 'RLS is on for backup_heartbeat');
select is(
  (select count(*)::int from pg_policies where schemaname = 'app_private' and tablename = 'backup_heartbeat'),
  0, 'backup_heartbeat has no policies');
select col_is_pk('app_private', 'backup_heartbeat', array['id'], 'backup_heartbeat pk is id');

select is(has_table_privilege('anon', 'app_private.backup_heartbeat', 'select,insert,update,delete'), false, 'anon has no privileges');
select is(has_table_privilege('authenticated', 'app_private.backup_heartbeat', 'select,insert,update,delete'), false, 'authenticated has no privileges');

-- The keep-alive upsert (as the migration owner) keeps a single bounded row.
insert into app_private.backup_heartbeat (id, touched_at) values (true, now())
  on conflict (id) do update set touched_at = excluded.touched_at;
insert into app_private.backup_heartbeat (id, touched_at) values (true, now())
  on conflict (id) do update set touched_at = excluded.touched_at;
select is((select count(*)::int from app_private.backup_heartbeat), 1, 'repeated keep-alive writes keep exactly one row');
select throws_ok(
  $$insert into app_private.backup_heartbeat (id, touched_at) values (false, now())$$,
  '23514', null, 'only the single id = true row is allowed');

set local role authenticated;
select throws_ok($$select * from app_private.backup_heartbeat$$, '42501', null, 'authenticated cannot read the heartbeat');
reset role;

select * from finish();
rollback;
