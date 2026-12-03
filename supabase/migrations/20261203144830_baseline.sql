-- Baseline (D-25): a private schema for internal helpers, never exposed through the Data API.
-- No domain tables yet. Any table created later in public must enable RLS in the same migration.

create schema if not exists app_private;

revoke all on schema app_private from public, anon, authenticated;

-- Generic BEFORE UPDATE trigger function that stamps updated_at.
-- Hardened: empty search_path, and no EXECUTE for API roles (triggers do not need caller EXECUTE).
create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function app_private.set_updated_at() from public, anon, authenticated;
