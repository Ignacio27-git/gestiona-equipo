// @vitest-environment node
import { describe, expect, test } from "vitest";

import { listRepoFiles, readRepoFile, repoFileExists } from "./helpers/repo";

const ALLOWED_KEYS = ["$schema", "regions"];

function readConfig(): Record<string, unknown> {
  return JSON.parse(readRepoFile("vercel.json")) as Record<string, unknown>;
}

/** Violations of the vercel.json contract (empty = conforming). */
function violations(config: Record<string, unknown>): string[] {
  const found: string[] = [];
  for (const key of Object.keys(config)) {
    if (!ALLOWED_KEYS.includes(key)) found.push(`DRC-2 unexpected key ${key}`);
  }
  if (JSON.stringify(config.regions) !== JSON.stringify(["fra1"])) found.push("DRC-1 regions is not exactly [fra1]");
  return found;
}

describe("vercel.json contract", () => {
  test("DRC-1/2 exists, is valid JSON and pins fra1 with no other keys", () => {
    expect(repoFileExists("vercel.json")).toBe(true);
    expect(violations(readConfig())).toEqual([]);
  });

  test("detector is non-vacuous", () => {
    expect(violations({ regions: ["iad1"] })).toContain("DRC-1 regions is not exactly [fra1]");
    expect(violations({ regions: ["fra1", "iad1"] })).toContain("DRC-1 regions is not exactly [fra1]");
    expect(violations({ regions: ["fra1"], env: { A: "b" } })).toContain("DRC-2 unexpected key env");
    expect(violations({ $schema: "x", regions: ["fra1"] })).toEqual([]);
  });

  test("DRC-1 no source file overrides the region with preferredRegion", () => {
    for (const file of listRepoFiles("src")) {
      expect(readRepoFile(file), file).not.toMatch(/preferredRegion/);
    }
  });

  test("DRC-3 no NEXT_PUBLIC_ Supabase variable in env example or deploy config", () => {
    for (const file of [".env.example", "vercel.json"]) {
      if (repoFileExists(file)) expect(readRepoFile(file), file).not.toMatch(/NEXT_PUBLIC_SUPABASE/);
    }
  });
});
