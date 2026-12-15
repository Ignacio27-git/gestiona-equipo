import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  COMPETITION_MAX_LENGTH,
  defaultFormationFor,
  FORMAT_BOUNDS,
  FORMATIONS,
  formationsFor,
  NAME_MAX_LENGTH,
  PLAYERS_ON_FIELD_OPTIONS,
  POSITIONS,
  ROUND_BOUNDS,
  SHIRT_NUMBER_BOUNDS,
  SORT_MODES,
} from "./presentation";

describe("team presentation module", () => {
  it("re-exports the runtime bounds the UI renders (D-24)", () => {
    expect(FORMAT_BOUNDS.periodMinutes).toEqual({ min: 1, max: 60 });
    expect(PLAYERS_ON_FIELD_OPTIONS).toEqual([7, 8, 11]);
    expect(SHIRT_NUMBER_BOUNDS).toEqual({ min: 1, max: 99 });
    expect(NAME_MAX_LENGTH).toBe(60);
    expect(POSITIONS).toEqual(["GK", "DEF", "MID", "FWD"]);
    expect(SORT_MODES).toEqual(["manual", "position", "position-desc", "number"]);
    expect(ROUND_BOUNDS).toEqual({ min: 1, max: 99 });
    expect(COMPETITION_MAX_LENGTH).toBe(60);
  });

  it("re-exports the formation catalog the pitch renders (D.4)", () => {
    expect(FORMATIONS).toHaveLength(17);
    expect(formationsFor(11).map((formation) => formation.name)).toContain("4-2-3-1");
    expect(defaultFormationFor(7)?.id).toBe("f7-3-2-1");
  });
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

/** A value import from the domain: not `import type`, and not a braced list made only of `type` specifiers. */
function hasRuntimeDomainImport(source: string): boolean {
  const statements = source.matchAll(/import\s+(?!type\s)([^;]*?)\s+from\s+["']@\/domain[^"']*["']/g);
  return [...statements].some(([, clause]) => {
    const named = /^\{([^}]*)\}$/.exec((clause ?? "").trim());
    if (named === null) return true;
    return (named[1] ?? "")
      .split(",")
      .map((specifier) => specifier.trim())
      .filter(Boolean)
      .some((specifier) => !specifier.startsWith("type "));
  });
}

describe("UI imports from the domain (S-TSP-12)", () => {
  it("detects a runtime import and accepts type-only ones", () => {
    expect(hasRuntimeDomainImport('import { POSITIONS } from "@/domain/player";')).toBe(true);
    expect(hasRuntimeDomainImport('import { type Position, POSITIONS } from "@/domain/player";')).toBe(true);
    expect(hasRuntimeDomainImport('import { type Position } from "@/domain/player";')).toBe(false);
    expect(hasRuntimeDomainImport('import type { Position } from "@/domain/player";')).toBe(false);
  });

  it("never takes runtime values from @/domain in src/app: only types", () => {
    const offenders = sourceFiles(join(process.cwd(), "src", "app")).filter((file) =>
      hasRuntimeDomainImport(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
