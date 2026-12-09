// @vitest-environment node
import { describe, expect, test } from "vitest";

import { MIGRATIONS_DIR, listMigrations, readRepoFile } from "./helpers/repo";
import { stripSqlNoise } from "./helpers/sql";
import { readTomlValue } from "./helpers/toml";

function baselineRaw(): string {
  const file = listMigrations().find((name) => /^\d{14}_baseline\.sql$/.test(name));
  expect(file, "a <14 digits>_baseline.sql migration must exist").toBeDefined();
  return readRepoFile(`${MIGRATIONS_DIR}/${file}`);
}

/** Without comments, literals and function bodies: for statements outside the body. */
function baselineSql(): string {
  return stripSqlNoise(baselineRaw());
}

/** Only line comments removed, so the function body stays inspectable. */
function baselineWithBody(): string {
  return baselineRaw().replace(/--.*$/gm, "").toLowerCase().replace(/\s+/g, " ");
}

describe("baseline migration", () => {
  test("S8.1 creates the app_private schema idempotently", () => {
    expect(baselineSql()).toContain("create schema if not exists app_private;");
  });

  test("S8.2 defines app_private.set_updated_at() as a trigger that stamps updated_at", () => {
    const sql = baselineWithBody();
    expect(sql).toMatch(/create or replace function app_private\.set_updated_at\(\) returns trigger/);
    expect(sql).toMatch(/new\.updated_at := (pg_catalog\.)?now\(\)/);
    expect(sql).toContain("return new;");
  });

  test("S8.3 creates no tables and nothing in public", () => {
    const sql = baselineSql();
    expect(sql).not.toMatch(/create (?:\w+ )*table/);
    expect(sql).not.toMatch(/create (?:or replace )?(?:\w+ )*(?:function|view|type|sequence) (?:"?public"?\.)/);
  });

  test("S8.4 never grants app_private to anon or authenticated and keeps it out of the API", () => {
    const sql = baselineSql();
    expect(sql).not.toMatch(/grant [^;]*(anon|authenticated)/);
    expect(sql).toMatch(/revoke all on schema app_private from public, anon, authenticated;/);
    const schemas = readTomlValue(readRepoFile("supabase/config.toml"), "api", "schemas") as string[];
    expect(schemas).not.toContain("app_private");
  });

  test("S8.5 hardens the trigger function with an empty search_path and no public EXECUTE", () => {
    const sql = baselineSql();
    expect(sql).toContain("set search_path = ''");
    expect(sql).toMatch(
      /revoke all on function app_private\.set_updated_at\(\) from public, anon, authenticated;/,
    );
  });
});
