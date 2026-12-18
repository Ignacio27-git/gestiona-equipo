// @vitest-environment node
import { describe, expect, test } from "vitest";

import { MIGRATIONS_DIR, listMigrations, readRepoFile } from "./helpers/repo";
import { findAppPrivateGrants, findRecursivePolicies, stripSqlNoise } from "./helpers/sql";

describe("findRecursivePolicies", () => {
  test("flags a policy that queries the table it protects", () => {
    const sql = `
      create policy own_team on public.memberships for select to authenticated
        using (exists (select 1 from public.memberships m where m.user_id = auth.uid()));
    `;
    expect(findRecursivePolicies(sql)).toEqual(["own_team on memberships"]);
  });

  test("flags unqualified self-references and joins", () => {
    const sql = `
      create policy a on teams for select using (id in (select team_id from teams));
      create policy b on public.teams for select using (exists (select 1 from public.profiles p join public.teams t on true));
    `;
    expect(findRecursivePolicies(sql)).toEqual(["a on teams", "b on teams"]);
  });

  test("accepts policies that use helper functions only", () => {
    const sql = `
      create policy teams_select on public.teams for select to authenticated
        using ((select app_rls.is_club_admin()) or app_rls.is_team_member(id));
      create policy memberships_own on public.memberships for select to authenticated
        using (user_id = (select auth.uid()));
    `;
    expect(findRecursivePolicies(sql)).toEqual([]);
  });

  test("accepts a policy that reads a different table", () => {
    const sql = "create policy p on public.teams for select using (exists (select 1 from public.profiles));";
    expect(findRecursivePolicies(sql)).toEqual([]);
  });

  test("ignores a self-reference that only appears in a comment or a string", () => {
    const sql = `
      -- create policy x on public.teams using (exists (select 1 from public.teams));
      create policy y on public.teams for select using (name <> 'from public.teams');
    `;
    expect(findRecursivePolicies(sql)).toEqual([]);
  });
});

describe("findAppPrivateGrants", () => {
  test("flags grants that mention app_private", () => {
    const sql = `
      grant usage on schema app_private to authenticated;
      grant execute on function app_private.is_active(uuid) to authenticated;
      alter default privileges in schema app_private grant all on tables to anon;
    `;
    expect(findAppPrivateGrants(sql)).toHaveLength(3);
  });

  test("accepts revokes and grants on other schemas", () => {
    const sql = `
      revoke all on schema app_private from public, anon, authenticated;
      grant usage on schema app_rls to authenticated;
      grant select on public.teams to authenticated;
    `;
    expect(findAppPrivateGrants(sql)).toEqual([]);
  });
});

describe("real migrations (S-TA-18, D-25)", () => {
  const files = listMigrations();

  test("at least one migration is scanned", () => {
    expect(files.length).toBeGreaterThan(1);
  });

  test("no migration grants anything on app_private to any role", () => {
    for (const file of files) {
      expect(findAppPrivateGrants(readRepoFile(`${MIGRATIONS_DIR}/${file}`)), file).toEqual([]);
    }
  });

  test("no policy queries the table it protects", () => {
    for (const file of files) {
      expect(findRecursivePolicies(readRepoFile(`${MIGRATIONS_DIR}/${file}`)), file).toEqual([]);
    }
  });

  test("the live-match migration is append-only: RLS on, select and insert only, no update or delete", () => {
    const file = files.find((name) => /^\d{14}_live_match\.sql$/.test(name));
    expect(file, "an <ts>_live_match.sql migration must exist").toBeDefined();
    const sql = stripSqlNoise(readRepoFile(`${MIGRATIONS_DIR}/${file}`));
    for (const table of ["match_events", "match_guests"]) {
      expect(sql, table).toContain(`create table public.${table}`);
      expect(sql, table).toContain(`alter table public.${table} enable row level security`);
      expect(sql, table).toContain(`grant select, insert on table public.${table} to authenticated`);
      expect(sql, `${table} update policy`).not.toMatch(new RegExp(`create policy \\w+ on public\\.${table}\\s+for update`));
      expect(sql, `${table} delete policy`).not.toMatch(new RegExp(`create policy \\w+ on public\\.${table}\\s+for delete`));
      expect(sql, `${table} update or delete grant`).not.toMatch(
        new RegExp(`grant[^;]*\\b(update|delete|all)\\b[^;]*on (table )?public\\.${table}[^;]*to`),
      );
    }
    expect(findRecursivePolicies(sql)).toEqual([]);
  });

  test("the team_sources migration is least-privilege: RLS and grants in one file, select and insert only (RTO-9)", () => {
    const file = files.find((name) => /^\d{14}_team_sources\.sql$/.test(name));
    expect(file, "an <ts>_team_sources.sql migration must exist").toBeDefined();
    const sql = stripSqlNoise(readRepoFile(`${MIGRATIONS_DIR}/${file}`));
    expect(sql).toContain("create table public.team_sources");
    expect(sql).toContain("alter table public.team_sources enable row level security");
    expect(sql).toContain("revoke all on table public.team_sources from public, anon, authenticated");
    expect(sql).toContain("grant select, insert on table public.team_sources to authenticated");
    expect(sql).not.toMatch(/create policy \w+ on public\.team_sources\s+for (update|delete|all)/);
    expect(sql).not.toMatch(/grant[^;]*(update|delete|all)[^;]*on (table )?public\.team_sources[^;]*to/);
    expect(findRecursivePolicies(sql)).toEqual([]);
  });

  test("the rfaf-refresh migration guards source_ref and adds no grant or policy on team_sources (RR-12, RR-13)", () => {
    const file = files.find((name) => /^\d{14}_rfaf_refresh\.sql$/.test(name));
    expect(file, "an <ts>_rfaf_refresh.sql migration must exist").toBeDefined();
    const sql = stripSqlNoise(readRepoFile(`${MIGRATIONS_DIR}/${file}`));
    for (const table of ["players", "matches"]) {
      expect(sql, `${table} column grant`).toContain(`grant update (source_ref) on table public.${table} to authenticated`);
      expect(sql, `${table} guard trigger`).toMatch(
        new RegExp(String.raw`create trigger ${table}_guard_source_ref\s+before insert or update of source_ref on public\.${table}`),
      );
    }
    expect(sql).toContain("create function app_private.guard_source_ref()");
    expect(sql).not.toMatch(/team_sources/);
    expect(findAppPrivateGrants(sql)).toEqual([]);
    expect(findRecursivePolicies(sql)).toEqual([]);
  });

  test("the auth-teams migration exists and creates the three public tables with policies", () => {
    const file = files.find((name) => /^\d{14}_auth_teams\.sql$/.test(name));
    expect(file, "an <ts>_auth_teams.sql migration must exist").toBeDefined();
    const sql = readRepoFile(`${MIGRATIONS_DIR}/${file}`).toLowerCase();
    for (const table of ["teams", "memberships", "profiles"]) {
      expect(sql).toContain(`create table public.${table}`);
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
    expect(sql).toContain("create schema if not exists app_rls");
  });
});
