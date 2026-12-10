// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, test } from "vitest";

const ROOT = process.cwd();
const ADMIN_MODULE = "src/infrastructure/supabase/admin.ts";

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path));
}

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const allSources = sources("src");

describe("the Supabase secret key (CA-2, S-CA-12, S-AS-10)", () => {
  test("exactly one source module reads SUPABASE_SECRET_KEY, and it is the admin module", () => {
    const readers = allSources.filter((path) => read(path).includes("SUPABASE_SECRET_KEY"));

    expect(readers).toEqual([ADMIN_MODULE]);
  });

  test("the admin module is server-only", () => {
    expect(read(ADMIN_MODULE)).toMatch(/^import "server-only";/m);
  });

  test("only src/composition imports the admin module", () => {
    // Aliased ("@/infrastructure/supabase/admin") or relative from the same folder ("./admin").
    const importers = allSources.filter(
      (path) =>
        /infrastructure\/supabase\/admin["']/.test(read(path)) ||
        (path.startsWith("src/infrastructure/supabase/") && /from "\.\/admin"/.test(read(path))),
    );

    expect(importers.length).toBeGreaterThan(0);
    expect(importers.filter((path) => !path.startsWith("src/composition/"))).toEqual([]);
  });

  test("the secret key is never echoed by the repository: only the variable name appears in .env.example", () => {
    const example = read(".env.example");

    expect(example).toMatch(/^SUPABASE_SECRET_KEY=$/m);
  });

  test("no source deletes accounts (CA-9)", () => {
    const offenders = allSources.filter((path) => /deleteUser/.test(read(path)));

    expect(offenders).toEqual([]);
  });
});
