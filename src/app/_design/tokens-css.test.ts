import { describe, expect, test } from "vitest";

import { findRules, parseCss, tokensOf } from "@/app/_design/tokens-css";

const CSS = `
/* comment with { braces } and --fake: 1; */
:root, [data-theme="light"] { --board: #f3f5f2; --shadow: 0 2px 4px rgba(10,20,12,.35); color-scheme: light; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --board: #232a28; }
}
[data-theme="dark"] { --board: #232a28; }
@theme inline { --color-board: var(--board); }
@layer components {
  .magnet { box-shadow: 0 0 0 3px var(--board), var(--shadow); }
}
`;

describe("parseCss", () => {
  test("extracts the declarations of a plain rule and ignores comments", () => {
    const [rule] = findRules(parseCss(CSS), ':root, [data-theme="light"]');
    expect(rule?.declarations).toMatchObject({
      "--board": "#f3f5f2",
      "color-scheme": "light",
    });
    expect(Object.keys(rule?.declarations ?? {})).not.toContain("--fake");
  });

  test("keeps commas and parentheses inside values", () => {
    const [rule] = findRules(parseCss(CSS), ':root, [data-theme="light"]');
    expect(rule?.declarations["--shadow"]).toBe("0 2px 4px rgba(10,20,12,.35)");
  });

  test("records the enclosing at-rule of nested rules", () => {
    const [rule] = findRules(parseCss(CSS), ':root:not([data-theme="light"])');
    expect(rule?.context).toEqual(["@media (prefers-color-scheme: dark)"]);
    expect(rule?.declarations["--board"]).toBe("#232a28");
  });

  test("parses at-rule bodies that hold declarations directly", () => {
    const [rule] = findRules(parseCss(CSS), "@theme inline");
    expect(rule?.declarations["--color-board"]).toBe("var(--board)");
  });

  test("reads rules nested in a layer", () => {
    const [rule] = findRules(parseCss(CSS), ".magnet");
    expect(rule?.context).toEqual(["@layer components"]);
    expect(rule?.declarations["box-shadow"]).toBe("0 0 0 3px var(--board), var(--shadow)");
  });
});

describe("tokensOf", () => {
  test("keeps only custom properties", () => {
    const [rule] = findRules(parseCss(CSS), ':root, [data-theme="light"]');
    expect(tokensOf(rule!)).toEqual({
      "--board": "#f3f5f2",
      "--shadow": "0 2px 4px rgba(10,20,12,.35)",
    });
  });
});
