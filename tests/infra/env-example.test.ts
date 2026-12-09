// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readRepoFile } from "./helpers/repo";

const EXPECTED_NAMES = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "RFAF_CONTACT",
];

function assignments(): string[] {
  return readRepoFile(".env.example")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

describe(".env.example", () => {
  test("S1.1 every assignment is NAME= with an empty value", () => {
    const lines = assignments();
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).toMatch(/^[A-Z][A-Z0-9_]*=$/);
    }
  });

  test("S1.2 lists exactly the server-only names (Supabase plus RFAF_CONTACT)", () => {
    const names = assignments().map((line) => line.slice(0, -1));
    expect([...names].sort()).toEqual([...EXPECTED_NAMES].sort());
    expect(names.filter((name) => name.startsWith("NEXT_PUBLIC_"))).toEqual([]);
  });
});
