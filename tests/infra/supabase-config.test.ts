// @vitest-environment node
import { describe, expect, test } from "vitest";

import { listRepoFiles, readRepoFile, repoFileExists } from "./helpers/repo";
import { readTomlValue } from "./helpers/toml";

const config = () => readRepoFile("supabase/config.toml");

describe("supabase/config.toml", () => {
  test("S5.1 has the lowercase ASCII project_id gestiona-equipo", () => {
    const projectId = readTomlValue(config(), "", "project_id");
    expect(projectId).toBe("gestiona-equipo");
    expect(projectId).toMatch(/^[a-z0-9-]+$/);
  });

  test("S5.2 pins Postgres major version 17", () => {
    expect(readTomlValue(config(), "db", "major_version")).toBe(17);
  });

  test("S5.3 disables public sign-up", () => {
    expect(readTomlValue(config(), "auth", "enable_signup")).toBe(false);
  });

  test("S-AS-1 keeps anonymous sign-ins off and requires passwords of at least 10 characters", () => {
    expect(readTomlValue(config(), "auth", "enable_anonymous_sign_ins")).toBe(false);
    expect(readTomlValue(config(), "auth", "minimum_password_length")).toBeGreaterThanOrEqual(10);
  });

  test("S5.4 disables analytics and storage", () => {
    expect(readTomlValue(config(), "analytics", "enabled")).toBe(false);
    expect(readTomlValue(config(), "storage", "enabled")).toBe(false);
  });

  test.each([
    ["api", 54321],
    ["db", 54322],
    ["studio", 54323],
    ["local_smtp", 54324],
  ])("S5.5 [%s] uses the default port %i", (section, port) => {
    expect(readTomlValue(config(), section, "port")).toBe(port);
  });

  test("S5.6 leaves no config.jsonc or backup files behind", () => {
    expect(repoFileExists("supabase/config.jsonc")).toBe(false);
    const backups = listRepoFiles("supabase").filter((file) => file.endsWith(".bak"));
    expect(backups).toEqual([]);
    expect(repoFileExists("supabase/config.toml")).toBe(true);
  });

  test("S8.4 does not expose app_private through the API", () => {
    const schemas = readTomlValue(config(), "api", "schemas");
    expect(schemas).toEqual(["public", "graphql_public"]);
  });

  test("S9.1 has no seed file and seeding is disabled", () => {
    expect(repoFileExists("supabase/seed.sql")).toBe(false);
    expect(readTomlValue(config(), "db.seed", "enabled")).toBe(false);
  });
});
