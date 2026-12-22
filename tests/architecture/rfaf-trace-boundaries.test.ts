// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, test } from "vitest";

const ROOT = process.cwd();

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path));
}

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("the RFAF import trace stays inside its layer (D-53, RID-11)", () => {
  test("the adapter never writes to the console: only the composition does", () => {
    const rfaf = sources("src/infrastructure/rfaf");
    expect(rfaf).toContain("src/infrastructure/rfaf/trace.ts");
    expect(rfaf.filter((path) => /\bconsole\./.test(read(path)))).toEqual([]);
  });

  test("the domain and the application know nothing about the trace", () => {
    const offenders = [...sources("src/domain"), ...sources("src/application")].filter((path) =>
      /RfafTraceEvent|infrastructure\/rfaf/.test(read(path)),
    );
    expect(offenders).toEqual([]);
  });

  test("the composition reaches the trace type only through the public entry", () => {
    const composition = read("src/composition/rfaf.ts");
    expect(composition).not.toMatch(/infrastructure\/rfaf\/trace/);
  });
});
