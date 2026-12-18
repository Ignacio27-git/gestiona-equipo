// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, test } from "vitest";

const ROOT = process.cwd();

function sources(dir: string): string[] {
  try {
    statSync(join(ROOT, dir));
  } catch {
    return [];
  }
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path));
}

/** The only places that may name the refresh use case: its definition, the composition, the admin action, the form that submits it and the failure type its messages read. */
const ALLOWED = [
  "src/application/importer/team-refresh.ts",
  "src/composition/admin.ts",
  "src/composition/index.ts",
  "src/app/admin/equipos/[teamId]/actions.ts",
  "src/app/admin/_messages.ts",
  "src/app/admin/equipos/[teamId]/RfafRefreshForm.tsx",
];

describe("the refresh runs only on an explicit admin action (RR-1 S4)", () => {
  const all = sources("src");
  const referencing = all.filter((path) => /refreshRfafTeam|previewTeamRefresh|confirmTeamRefresh|team-refresh/.test(readFileSync(join(ROOT, path), "utf8")));

  test("the scan sees the use case and its composition", () => {
    expect(referencing).toContain("src/application/importer/team-refresh.ts");
    expect(referencing).toContain("src/composition/admin.ts");
  });

  test("only the use case, the composition and the admin action reference it", () => {
    expect(referencing.filter((path) => !ALLOWED.includes(path))).toEqual([]);
  });

  test("no scheduler, timer or route handler is among the files that call it", () => {
    for (const path of referencing) {
      expect(readFileSync(join(ROOT, path), "utf8"), path).not.toMatch(/setInterval|setTimeout|cron|schedule|unstable_after|\bafter\(/i);
      expect(path, path).not.toMatch(/route\.ts$|\/api\//);
    }
  });

  test("Vercel and the workflows configure no cron that could trigger it", () => {
    expect(readFileSync(join(ROOT, "vercel.json"), "utf8")).not.toMatch(/crons?/i);
    for (const entry of readdirSync(join(ROOT, ".github", "workflows"))) {
      expect(readFileSync(join(ROOT, ".github", "workflows", entry), "utf8"), entry).not.toMatch(/refreshRfafTeam|team-refresh|admin\/equipos/);
    }
  });
});
