-- backups (ROADMAP 1.11, BK-3): keep-alive row written by the daily backup job before the dump.
-- Technical value only (no personal data). Non-exposed schema, RLS on, no policies and no grants:
-- the job connects as the owner (postgres), so no role needs access (D-25).
create table app_private.backup_heartbeat (
  id boolean primary key default true check (id),
  touched_at timestamptz not null
);

revoke all on table app_private.backup_heartbeat from public, anon, authenticated;

alter table app_private.backup_heartbeat enable row level security;
