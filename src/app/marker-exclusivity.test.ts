// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, test } from "vitest";

import { parseCss } from "@/app/_design/tokens-css";

/**
 * The marker colour means "needs minutes" and nothing else (D-42, The Highlighter Rule).
 * Utilities and var(--marker) usages may only appear in the files below, all of which
 * express a needs-minutes state. A notice or a badge of another kind must not use it.
 */
const ALLOWLIST = [
  "src/app/globals.css",
  "src/app/_components/delta-badge/DeltaBadge.tsx",
  "src/app/_components/player-row/PlayerRow.tsx",
] as const;

const UTILITY =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:bg|border(?:-[trblxy])?|text|ring|outline|fill|stroke|decoration|shadow|from|via|to|divide|accent|caret)-(?:on-)?marker(?![\w-])/g;
const VARIABLE = /var\(--(?:on-)?marker\)/g;

const root = process.cwd();

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(path));
    else if (/\.(ts|tsx|css)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

type Hit = { file: string; line: number; text: string };

function hitsOf(file: string): Hit[] {
  const lines = readFileSync(file, "utf8").split("\n");
  const rel = relative(root, file).split(sep).join("/");
  const hits: Hit[] = [];
  lines.forEach((text, index) => {
    if (new RegExp(UTILITY.source).test(text) || new RegExp(VARIABLE.source).test(text)) {
      hits.push({ file: rel, line: index + 1, text: text.trim() });
    }
  });
  return hits;
}

const allHits = sourceFiles(join(root, "src")).flatMap(hitsOf);

describe("marker exclusivity", () => {
  test("marker classes and variables appear only in needs-minutes files", () => {
    const stray = allHits.filter((hit) => !(ALLOWLIST as readonly string[]).includes(hit.file));
    expect(
      stray.map((hit) => `${hit.file}:${hit.line}  ${hit.text}`),
      "marker used outside the needs-minutes allowlist",
    ).toEqual([]);
  });

  test("every allowlisted file still uses marker (no stale entries)", () => {
    for (const file of ALLOWLIST) {
      expect(
        allHits.filter((hit) => hit.file === file).length,
        `${file} no longer uses marker: remove it from the allowlist`,
      ).toBeGreaterThanOrEqual(1);
    }
  });

  test("in globals.css every rule painting var(--marker) is an owed rule", () => {
    const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
    const painting = parseCss(css).filter((rule) =>
      Object.entries(rule.declarations).some(([name, value]) => !name.startsWith("--") && /var\(--(?:on-)?marker\)/.test(value)),
    );
    expect(painting.length).toBeGreaterThan(0);
    for (const rule of painting) {
      expect(rule.selector, `rule ${rule.selector} paints the marker without [data-owed]`).toContain("[data-owed]");
    }
  });
});
