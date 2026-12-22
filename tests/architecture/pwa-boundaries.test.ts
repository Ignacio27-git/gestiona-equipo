// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { ESLint } from "eslint";
import { beforeAll, describe, expect, test } from "vitest";

const ROOT = process.cwd();
const IMPORT_RULE = "@typescript-eslint/no-restricted-imports";
const SW_MESSAGE = "Service worker code may only import";

const eslint = new ESLint();

// The first lint cold-starts type-aware linting (tens of seconds under a full parallel run). Pay it once here, with
// its own budget, so no single test inherits it and hits the 30 s test timeout.
beforeAll(() => eslint.lintText("export {};", { filePath: "src/domain/warm-up.ts" }), 120_000);

async function errors(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((message) => message.severity === 2);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
}

describe("the service worker never skips waiting (R-OS-10)", () => {
  test("the committed bundle has no skipWaiting", () => {
    expect(readFileSync(join(ROOT, "public/sw.js"), "utf8")).not.toContain("skipWaiting");
  });

  test("no source of the worker mentions it either", () => {
    const files = [...sourceFiles("src/infrastructure/pwa"), ...sourceFiles("src/application/pwa")];
    expect(files).toContain("src/infrastructure/pwa/service-worker.ts");
    for (const file of files) {
      expect(readFileSync(join(ROOT, file), "utf8"), file).not.toContain("skipWaiting");
    }
  });

  test("the bundle carries no test tooling", () => {
    expect(readFileSync(join(ROOT, "public/sw.js"), "utf8")).not.toMatch(/vitest/);
  });
});

describe("only the app PWA folder registers the worker (D-48)", () => {
  test("serviceWorker.register is called from src/app/_pwa and nowhere else", () => {
    const callers = [...sourceFiles("src"), ...sourceFiles("scripts")].filter((file) =>
      /serviceWorker\s*\.\s*register\s*\(/.test(readFileSync(join(ROOT, file), "utf8")),
    );
    expect(callers.length).toBeGreaterThan(0);
    for (const file of callers) expect(file.startsWith("src/app/_pwa/"), file).toBe(true);
  });
});

describe("worker adapter imports (ESLint)", () => {
  const code = (specifier: string) => `import { y } from "${specifier}";\nexport const v = y;\n`;

  test.each([
    ["@/application/access/route-guard"],
    ["@/infrastructure/supabase/server-client"],
    ["@/domain/team"],
    ["node:fs"],
    ["jspdf"],
  ])("src/infrastructure/pwa cannot import %s", async (specifier) => {
    const reported = await errors("src/infrastructure/pwa/x.ts", code(specifier));
    expect(reported).toContainEqual(
      expect.objectContaining({ ruleId: IMPORT_RULE, message: expect.stringContaining(SW_MESSAGE) }),
    );
  });

  test.each([
    ["src/infrastructure/pwa/x.ts", "@/application/pwa/classify-request"],
    ["src/infrastructure/pwa/x.ts", "@/infrastructure/pwa/sw-types"],
    ["src/infrastructure/pwa/x.ts", "./sw-types"],
    ["src/infrastructure/pwa/x.test.ts", "vitest"],
    ["src/infrastructure/pwa/fake-environment.ts", "vitest"],
    ["src/infrastructure/supabase/x.ts", "@/application/access/route-guard"],
  ])("%s can import %s", async (filePath, specifier) => {
    expect(await errors(filePath, code(specifier))).toEqual([]);
  });
});
