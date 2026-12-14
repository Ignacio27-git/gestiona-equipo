// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readRepoFile } from "./helpers/repo";

const pkg = JSON.parse(readRepoFile("package.json")) as {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

const normalize = (command: string | undefined) => (command ?? "").trim().replace(/\s+/g, " ");

describe("package.json Supabase scripts and CLI pin", () => {
  test.each([
    ["db:start", "supabase start"],
    ["db:stop", "supabase stop"],
    ["db:reset", "supabase db reset"],
    ["db:status", "supabase status"],
    ["test:db", "supabase test db"],
    ["test:integration", "vitest run --config vitest.integration.config.ts"],
  ])("S4.1 %s runs `%s`", (name, command) => {
    expect(normalize(pkg.scripts[name])).toBe(command);
  });

  test("S4.2 supabase is an exact 3.x version >= 3.3.0 (no range operators)", () => {
    const version = pkg.devDependencies.supabase;
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    const [major, minor] = (version as string).split(".").map(Number);
    expect(major).toBe(3);
    expect(minor).toBeGreaterThanOrEqual(3);
  });

  test("S4.3 minimumReleaseAgeExclude never mentions supabase", () => {
    const workspace = readRepoFile("pnpm-workspace.yaml");
    const packageJsonText = readRepoFile("package.json");
    expect(workspace.toLowerCase()).toContain("minimumreleaseageexclude");
    const excludeLines = workspace
      .split(/\r?\n/)
      .filter((line) => line.trim().startsWith("- "))
      .join("\n");
    expect(excludeLines).not.toMatch(/supabase/i);
    expect(packageJsonText).not.toMatch(/minimumReleaseAgeExclude/);
  });

  test("S4.4 the lockfile resolves supabase to the pinned version", () => {
    const lock = readRepoFile("pnpm-lock.yaml");
    const pinned = pkg.devDependencies.supabase as string;
    const block = /^ {6}supabase:\r?\n {8}specifier: (\S+)\r?\n {8}version: (\S+)/m.exec(lock);
    expect(block).not.toBeNull();
    expect(block?.[1]).toBe(pinned);
    expect(block?.[2]).toBe(pinned);
  });
});

describe("package.json RFAF spike wiring", () => {
  test("rfaf:spike runs the script through tsx", () => {
    expect(normalize(pkg.scripts["rfaf:spike"])).toBe("tsx scripts/rfaf-spike.ts");
    expect(pkg.devDependencies.tsx).toBeDefined();
  });

  test("node-html-parser is a production dependency", () => {
    expect(pkg.dependencies["node-html-parser"]).toBeDefined();
  });
});
