// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readRepoFile } from "./helpers/repo";

const lines = readRepoFile(".gitignore")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"));

describe(".gitignore", () => {
  test.each(["/supabase/.temp/", "/supabase/.branches/", "supabase/.env"])(
    "S3.1 ignores %s",
    (rule) => {
      expect(lines).toContain(rule);
    },
  );

  test("RP-10 ignores the raw RFAF capture folder", () => {
    expect(lines).toContain("/.rfaf-captures/");
  });

  test("S3.1 ignores .env.local through the .env.* rule", () => {
    expect(lines).toContain(".env.*");
  });

  test("S3.2 keeps .env.example tracked and after the .env.* rule", () => {
    expect(lines).toContain("!.env.example");
    expect(lines.indexOf("!.env.example")).toBeGreaterThan(lines.indexOf(".env.*"));
  });
});
