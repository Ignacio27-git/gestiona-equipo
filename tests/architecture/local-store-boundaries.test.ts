// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { ESLint } from "eslint";
import { beforeAll, describe, expect, test } from "vitest";

const ROOT = process.cwd();
const IMPORT_RULE = "@typescript-eslint/no-restricted-imports";
const ADAPTER = "@/infrastructure/local-store";
const FOLDER = "src/app/_local-store/";

const eslint = new ESLint();

// The first lint cold-starts type-aware linting (tens of seconds under a full parallel run). Pay it once here, with
// its own budget, so no single test inherits it and hits the 30 s test timeout.
beforeAll(() => eslint.lintText("export {};", { filePath: "src/domain/warm-up.ts" }), 120_000);

async function errors(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((message) => message.severity === 2);
}

const valueImport = (specifier: string) => `import { y } from "${specifier}";\nexport const v = y;\n`;
const typeImport = (specifier: string) => `import type { Y } from "${specifier}";\nexport type V = Y;\n`;

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
}

describe("the IndexedDB adapter is reachable from one app folder only (D-49)", () => {
  test.each([
    ["src/app/_pwa/x.ts", valueImport(ADAPTER)],
    ["src/app/equipos/x.tsx", valueImport(ADAPTER)],
    ["src/app/_pwa/x.ts", typeImport(ADAPTER)],
    ["src/app/_pwa/x.ts", valueImport(`${ADAPTER}/indexeddb-event-log`)],
  ])("%s cannot import the adapter", async (filePath, code) => {
    const reported = await errors(filePath, code);
    expect(reported).toContainEqual(expect.objectContaining({ ruleId: IMPORT_RULE }));
  });

  test("the composition folder cannot value-import the adapter: it loads it with import()", async () => {
    const reported = await errors(`${FOLDER}x.ts`, valueImport(ADAPTER));
    expect(reported).toContainEqual(
      expect.objectContaining({ ruleId: IMPORT_RULE, message: expect.stringContaining("import()") }),
    );
  });

  test.each([
    [`${FOLDER}x.ts`, valueImport(`${ADAPTER}/indexeddb-event-log`)],
    [`${FOLDER}x.ts`, typeImport(`${ADAPTER}/indexeddb-event-log`)],
    [`${FOLDER}x.ts`, valueImport("@/infrastructure/memory/in-memory-event-store")],
    [`${FOLDER}x.ts`, valueImport("@/infrastructure/supabase/server-client")],
    [`${FOLDER}x.ts`, valueImport("dexie")],
    [`${FOLDER}x.ts`, valueImport("jspdf")],
    [`${FOLDER}x.ts`, valueImport("../other")],
    [`${FOLDER}x.ts`, valueImport("@/domain/match")],
  ])("%s cannot import this other thing: %#", async (filePath, code) => {
    const reported = await errors(filePath, code);
    expect(reported).toContainEqual(expect.objectContaining({ ruleId: IMPORT_RULE }));
  });

  test.each([
    [`${FOLDER}x.ts`, typeImport(ADAPTER)],
    [`${FOLDER}x.ts`, typeImport("@/domain/match")],
    [`${FOLDER}x.ts`, valueImport("@/application/match/record-offline-event")],
    [`${FOLDER}x.ts`, valueImport("@/infrastructure/pdf")],
    [`${FOLDER}x.ts`, valueImport("./other")],
    [`${FOLDER}x.test.ts`, valueImport("fake-indexeddb")],
  ])("%s may import this: %#", async (filePath, code) => {
    expect(await errors(filePath, code)).toEqual([]);
  });

  test("the folder is the only place of src that names the adapter, since ESLint ignores import()", () => {
    const own = "src/infrastructure/local-store/";
    const namers = sources("src").filter((file) => readFileSync(join(ROOT, file), "utf8").includes(ADAPTER));
    expect(namers.some((file) => file.startsWith(FOLDER))).toBe(true);
    for (const file of namers) {
      expect(file.startsWith(FOLDER) || file.startsWith(own), file).toBe(true);
    }
  });
});
