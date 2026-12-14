// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/** Import specifiers the match model and use cases must never reach (S11.1, S11.3; D-04, D-06). */
const FORBIDDEN = [
  { name: "RFAF adapter", pattern: /^@\/infrastructure\/rfaf(\/|$)/ },
  { name: "importer use cases", pattern: /^@\/application\/importer(\/|$)/ },
  { name: "importer scripts", pattern: /^(@\/|\.\.?\/)*scripts(\/|$)/ },
  { name: "React", pattern: /^react(-dom)?(\/|$)/ },
  { name: "Next", pattern: /^next(\/|$)/ },
  { name: "Supabase", pattern: /^@supabase\// },
  { name: "IndexedDB", pattern: /^(dexie|idb)(\/|$)/ },
];

const CLOCK = /\bDate\.now\s*\(|\bnew\s+Date\s*\(\s*\)|\bperformance\.now\s*\(/;

const IMPORT = /(?:^|\n)\s*(?:import|export)\b[^;'"]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']/g;

function forbiddenImports(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(IMPORT)) {
    const specifier = match[1] ?? match[2] ?? "";
    const rule = FORBIDDEN.find(({ pattern }) => pattern.test(specifier));
    if (rule) found.push(`${rule.name}: ${specifier}`);
  }
  return found;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("forbiddenImports (scanner self-check)", () => {
  test.each([
    ['import { x } from "@/infrastructure/rfaf";', "RFAF adapter"],
    ['import { x } from "@/application/importer/team-importer";', "importer use cases"],
    ['import React from "react";', "React"],
    ['import { cookies } from "next/headers";', "Next"],
    ['import { createClient } from "@supabase/supabase-js";', "Supabase"],
    ['import Dexie from "dexie";', "IndexedDB"],
    ['export { x } from "@/infrastructure/rfaf/client";', "RFAF adapter"],
  ])("flags %s", (source, name) => {
    expect(forbiddenImports(source).map((found) => found.split(":")[0])).toEqual([name]);
  });

  test.each([
    'import { x } from "@/domain/team";',
    'import type { Y } from "./match";',
    'import { z } from "@/application/team/guard";',
    'import { n } from "@/application/importers-not";',
  ])("allows %s", (source) => {
    expect(forbiddenImports(source)).toEqual([]);
  });
});

describe("match modules stay source-agnostic and clock-free", () => {
  const domainFiles = sourceFiles("src/domain/match");
  const applicationFiles = sourceFiles("src/application/match");

  test("the scan covers real source files", () => {
    expect(domainFiles.length).toBeGreaterThan(0);
    expect(applicationFiles.length).toBeGreaterThan(0);
  });

  test.each([...domainFiles, ...applicationFiles])("%s imports no RFAF, importer, UI or storage module", (file) => {
    expect(forbiddenImports(readFileSync(file, "utf8"))).toEqual([]);
  });

  test.each(domainFiles)("%s never reads a clock (D-04)", (file) => {
    expect(CLOCK.test(readFileSync(file, "utf8"))).toBe(false);
  });
});
