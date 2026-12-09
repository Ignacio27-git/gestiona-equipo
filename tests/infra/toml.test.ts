// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readTomlValue } from "./helpers/toml";

const SAMPLE = `
# top-level comment
project_id = "gestiona-equipo" # trailing comment

[api]
enabled = true
port = 54321
schemas = ["public", "graphql_public"]

[db]
port = 54322
major_version = 17

[db.seed]
enabled = false
sql_paths = ["./seed.sql"]

[auth]
# enable_signup = true
enable_signup = false
site_url = "http://127.0.0.1:3000"
`;

describe("readTomlValue", () => {
  test("reads a top-level string and strips the trailing comment", () => {
    expect(readTomlValue(SAMPLE, "", "project_id")).toBe("gestiona-equipo");
  });

  test("reads integers and booleans with their native types", () => {
    expect(readTomlValue(SAMPLE, "db", "port")).toBe(54322);
    expect(readTomlValue(SAMPLE, "api", "enabled")).toBe(true);
    expect(readTomlValue(SAMPLE, "db.seed", "enabled")).toBe(false);
  });

  test("reads arrays of strings", () => {
    expect(readTomlValue(SAMPLE, "api", "schemas")).toEqual(["public", "graphql_public"]);
  });

  test("is section-aware: the same key in two sections resolves per section", () => {
    expect(readTomlValue(SAMPLE, "api", "port")).toBe(54321);
    expect(readTomlValue(SAMPLE, "db", "port")).toBe(54322);
  });

  test("ignores commented-out assignments", () => {
    expect(readTomlValue(SAMPLE, "auth", "enable_signup")).toBe(false);
  });

  test("keeps a # that lives inside a string", () => {
    expect(readTomlValue('[x]\nname = "a#b"', "x", "name")).toBe("a#b");
  });

  test("returns undefined for missing keys and sections", () => {
    expect(readTomlValue(SAMPLE, "db", "nope")).toBeUndefined();
    expect(readTomlValue(SAMPLE, "storage", "enabled")).toBeUndefined();
  });

  test("does not leak top-level keys into sections", () => {
    expect(readTomlValue(SAMPLE, "api", "project_id")).toBeUndefined();
  });
});
