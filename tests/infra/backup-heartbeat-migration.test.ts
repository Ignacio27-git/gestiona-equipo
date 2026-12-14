// @vitest-environment node
import { describe, expect, test } from "vitest";

import { MIGRATIONS_DIR, listMigrations, readRepoFile } from "./helpers/repo";
import { findAppPrivateGrants, findPublicTablesWithoutRls, stripSqlNoise } from "./helpers/sql";

/** BK-3 as violations: technical table in app_private, RLS on, everything revoked, no grants, no policies. */
function violations(sql: string): string[] {
  const text = stripSqlNoise(sql);
  const found: string[] = [];
  if (!/create table app_private\.backup_heartbeat\s*\(/.test(text)) found.push("table is not app_private.backup_heartbeat");
  if (/create table (?:if not exists )?public\./.test(text)) found.push("creates a table in public");
  if (!/alter table app_private\.backup_heartbeat enable row level security/.test(text)) found.push("RLS not enabled");
  if (!/revoke all on table app_private\.backup_heartbeat from public, anon, authenticated/.test(text)) found.push("revoke missing");
  if (findAppPrivateGrants(sql).length > 0) found.push("grant on app_private present");
  if (/create policy/.test(text)) found.push("policy present");
  if (findPublicTablesWithoutRls(sql).length > 0) found.push("public table without RLS");
  return found;
}

const file = listMigrations().find((name) => /^\d{14}_backup_heartbeat\.sql$/.test(name));

describe("backup heartbeat migration (BK-3)", () => {
  test("exists and conforms", () => {
    expect(file, "a <ts>_backup_heartbeat.sql migration must exist").toBeDefined();
    expect(violations(readRepoFile(`${MIGRATIONS_DIR}/${file}`))).toEqual([]);
  });

  test.each([
    ["table in public", (t: string) => t.replace("app_private.backup_heartbeat (", "public.backup_heartbeat ("), "table is not"],
    ["RLS removed", (t: string) => t.replace(/alter table .* enable row level security;/, ""), "RLS not enabled"],
    ["revoke removed", (t: string) => t.replace(/revoke all[^;]*;/, ""), "revoke missing"],
    ["grant added", (t: string) => `${t}\ngrant select on table app_private.backup_heartbeat to anon;`, "grant on app_private"],
    ["policy added", (t: string) => `${t}\ncreate policy p on app_private.backup_heartbeat for select using (true);`, "policy present"],
  ])("fails when %s", (_name, mutate, expected) => {
    const base = file ? readRepoFile(`${MIGRATIONS_DIR}/${file}`) : "";
    const mutated = mutate(base);
    expect(mutated).not.toBe(base);
    expect(violations(mutated).join("|")).toContain(expected);
  });
});
