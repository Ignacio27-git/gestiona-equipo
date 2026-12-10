// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, test } from "vitest";

const ROOT = process.cwd();

function files(dir: string, accept: (path: string) => boolean): string[] {
  const absolute = join(ROOT, dir);
  try {
    statSync(absolute);
  } catch {
    return [];
  }
  return readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter(accept);
}

const isSource = (path: string) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path);

describe("server-only markers (D-25, AS-3)", () => {
  const serverFiles = [
    ...files("src/composition", isSource),
    ...files("src/infrastructure/supabase", isSource),
  ];

  test("the composition root and the Supabase adapters exist and are scanned", () => {
    expect(serverFiles).toContain("src/composition/index.ts");
    expect(serverFiles).toContain("src/infrastructure/supabase/server-client.ts");
  });

  test.each(serverFiles)("%s imports server-only first", (path) => {
    const firstCode = readFileSync(join(ROOT, path), "utf8")
      .split("\n")
      .find((line) => line.trim() !== "" && !line.trim().startsWith("//") && !line.trim().startsWith("*") && !line.trim().startsWith("/*"));
    expect(firstCode?.trim()).toBe('import "server-only";');
  });
});

describe("no Supabase variable reaches the browser (D-25, AS-3)", () => {
  const scanned = [
    ...files("src", isSource),
    ...files(".github", () => true),
    ...[".env.example", "next.config.ts", "vercel.json"],
  ];

  test("source and config never mention NEXT_PUBLIC_SUPABASE", () => {
    expect(scanned.length).toBeGreaterThan(50);
    const offenders = scanned.filter((path) => readFileSync(join(ROOT, path), "utf8").includes("NEXT_PUBLIC_SUPABASE"));
    expect(offenders).toEqual([]);
  });
});
