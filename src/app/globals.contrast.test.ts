// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { viewport } from "@/app/layout";
import { CONTRAST_PAIRS } from "@/app/_design/contrast-pairs";
import { findRules, parseCss, tokensOf } from "@/app/_design/tokens-css";
import { contrastRatio } from "@/app/_design/wcag";

const root = process.cwd();
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const rules = parseCss(css);

const LIGHT_SELECTOR = ':root, [data-theme="light"]';
const MEDIA_DARK_SELECTOR = ':root:not([data-theme="light"])';
const DARK_SELECTOR = '[data-theme="dark"]';

const light = tokensOf(findRules(rules, LIGHT_SELECTOR)[0]!);
const mediaDark = tokensOf(
  findRules(rules, MEDIA_DARK_SELECTOR).find((rule) =>
    rule.context.includes("@media (prefers-color-scheme: dark)"),
  )!,
);
const attributeDark = tokensOf(findRules(rules, DARK_SELECTOR)[0]!);

const themes = {
  light,
  dark: { ...light, ...attributeDark },
} as const;

const REQUIRED_TOKENS = [
  "board", "board-2", "ink", "ink-2", "line", "line-strong", "edge",
  "felt", "felt-2", "felt-line", "on-felt",
  "magnet", "magnet-gk", "on-magnet", "marker", "on-marker",
  "primary", "on-primary", "focus", "shadow", "lift",
];

// Tokens that change between themes (the magnets and the marker are objects, not surface).
const THEMED_TOKENS = [
  "board", "board-2", "ink", "ink-2", "line", "line-strong", "edge",
  "felt", "felt-2", "felt-line", "primary", "on-primary", "focus", "shadow", "lift",
];

describe("token set", () => {
  for (const [theme, tokens] of Object.entries(themes)) {
    test(`every required token exists in the ${theme} theme`, () => {
      for (const name of REQUIRED_TOKENS) {
        expect(tokens, `--${name} in ${theme}`).toHaveProperty(`--${name}`);
      }
    });
  }

  test("the dark theme overrides every themed token", () => {
    for (const name of THEMED_TOKENS) {
      expect(attributeDark, `--${name} override in dark`).toHaveProperty(`--${name}`);
    }
  });

  test("every colour token named in DESIGN.md exists in the resolved themes", () => {
    const design = readFileSync(join(root, "DESIGN.md"), "utf8");
    const colors = /^colors:\n((?:  .+\n)+)/m.exec(design)?.[1] ?? "";
    const names = [...colors.matchAll(/^ {2}([a-z0-9-]+):/gm)].map((m) => m[1] as string);
    expect(names.length).toBeGreaterThan(10);
    for (const name of names) {
      if (name.endsWith("-dark")) {
        expect(attributeDark, `--${name.slice(0, -5)} dark override`).toHaveProperty(
          `--${name.slice(0, -5)}`,
        );
      } else {
        expect(light, `--${name}`).toHaveProperty(`--${name}`);
      }
    }
  });

  test("every colour value in DESIGN.md equals the resolved token value", () => {
    const design = readFileSync(join(root, "DESIGN.md"), "utf8");
    const colors = /^colors:\r?\n((?:  .+\r?\n)+)/m.exec(design)?.[1] ?? "";
    const entries = [...colors.matchAll(/^ {2}([a-z0-9-]+):\s*"([^"]+)"/gm)].map(
      (m) => [m[1] as string, m[2] as string] as const,
    );
    expect(entries.length).toBeGreaterThan(10);
    // Hex lowercase; rgba without spaces and with a leading zero (".6" and "0.6" are the same value).
    const normalise = (value: string): string =>
      value
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(/(?<!\d)\.(\d)/g, "0.$1");
    for (const [name, documented] of entries) {
      const dark = name.endsWith("-dark");
      const token = dark ? name.slice(0, -5) : name;
      const actual = (dark ? attributeDark : light)[`--${token}`];
      expect(
        normalise(documented),
        `DESIGN.md colors.${name} must equal --${token}${dark ? " in the dark theme" : ""}`,
      ).toBe(normalise(actual ?? ""));
    }
  });

  test("the prefers-color-scheme dark block equals the [data-theme=dark] block", () => {
    expect(mediaDark).toEqual(attributeDark);
  });

  test("the dark theme only overrides tokens the light theme defines", () => {
    for (const name of Object.keys(attributeDark)) {
      expect(light, name).toHaveProperty(name);
    }
  });
});

describe("contrast manifest", () => {
  for (const [theme, tokens] of Object.entries(themes)) {
    for (const pair of CONTRAST_PAIRS) {
      test(`${theme}: ${pair.fg} on ${pair.bg} >= ${pair.min} (${pair.use})`, () => {
        const resolve = (name: string): string => {
          const scoped = pair.scope?.[name];
          const value = tokens[`--${scoped ?? name}`];
          if (value === undefined) throw new Error(`Missing token --${scoped ?? name} in ${theme}`);
          return value;
        };
        const fg = resolve(pair.fg);
        const bg = resolve(pair.bg);
        const ratio = contrastRatio(fg, bg);
        expect(
          ratio,
          `${theme}: ${pair.fg} (${fg}) on ${pair.bg} (${bg}) is ${ratio.toFixed(2)}:1, needs ${pair.min}:1 (${pair.use})`,
        ).toBeGreaterThanOrEqual(pair.min);
      });
    }
  }
});

describe("focus scope", () => {
  test("the pitch turns the focus ring white", () => {
    const pitch = findRules(rules, ".pitch")[0];
    expect(pitch?.declarations["--focus"]).toBe("var(--on-felt)");
  });
});

describe("type-magnet-minutes", () => {
  const rule = findRules(rules, "@utility type-magnet-minutes")[0];

  test("stays large text: font size >= 19px and weight >= 700", () => {
    expect(rule, "@utility type-magnet-minutes").toBeDefined();
    expect(Number.parseFloat(rule!.declarations["font-size"]!)).toBeGreaterThanOrEqual(19);
    expect(Number.parseInt(rule!.declarations["font-weight"]!, 10)).toBeGreaterThanOrEqual(700);
  });
});

describe("viewport", () => {
  test("theme-color per scheme equals the --board token of that theme", () => {
    const entries = viewport.themeColor as { media: string; color: string }[];
    const byMedia = Object.fromEntries(entries.map((entry) => [entry.media, entry.color]));
    expect(byMedia["(prefers-color-scheme: light)"]).toBe(themes.light["--board"]);
    expect(byMedia["(prefers-color-scheme: dark)"]).toBe(themes.dark["--board"]);
  });

  test("covers the display and declares both colour schemes", () => {
    expect(viewport.viewportFit).toBe("cover");
    expect(viewport.colorScheme).toBe("light dark");
  });
});
