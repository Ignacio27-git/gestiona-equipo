// @vitest-environment node
import { describe, expect, test } from "vitest";

import { parseStatusJson, toEnvLines } from "./local-supabase-env";

const STATUS = {
  API_URL: "http://127.0.0.1:54321",
  PUBLISHABLE_KEY: "sb_publishable_example",
  SECRET_KEY: "sb_secret_example",
  DB_URL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  ANON_KEY: "legacy",
};

describe("toEnvLines", () => {
  test("maps the status JSON to the server-only SUPABASE_* variables, in a fixed order", () => {
    expect(toEnvLines(STATUS)).toEqual([
      "SUPABASE_URL=http://127.0.0.1:54321",
      "SUPABASE_PUBLISHABLE_KEY=sb_publishable_example",
      "SUPABASE_SECRET_KEY=sb_secret_example",
    ]);
  });

  test("never emits legacy keys or the database URL, and never a NEXT_PUBLIC_ name", () => {
    const text = toEnvLines(STATUS).join("\n");
    expect(text).not.toContain("legacy");
    expect(text).not.toContain("postgresql://");
    expect(text).not.toContain("NEXT_PUBLIC_");
  });

  test("throws naming the missing status key", () => {
    expect(() => toEnvLines({ ...STATUS, SECRET_KEY: undefined })).toThrow(/SECRET_KEY/);
    expect(() => toEnvLines({ ...STATUS, API_URL: "" })).toThrow(/API_URL/);
  });

  test("another set of values maps the same way (no hardcoded output)", () => {
    expect(toEnvLines({ API_URL: "http://localhost:1", PUBLISHABLE_KEY: "p", SECRET_KEY: "s" })).toEqual([
      "SUPABASE_URL=http://localhost:1",
      "SUPABASE_PUBLISHABLE_KEY=p",
      "SUPABASE_SECRET_KEY=s",
    ]);
  });
});

describe("parseStatusJson", () => {
  test("ignores CLI chatter before the JSON object", () => {
    const raw = `A new version is available\n${JSON.stringify(STATUS)}\ntrailing`;
    expect(parseStatusJson(raw)).toEqual(STATUS);
  });

  test("throws when there is no JSON object", () => {
    expect(() => parseStatusJson("Supabase is not running")).toThrow(/JSON/);
  });
});
