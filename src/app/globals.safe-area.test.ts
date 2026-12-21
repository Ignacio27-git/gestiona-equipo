// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

const root = process.cwd();
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");

/** Declarations of the first top-level-in-layer rule for `selector` (the base layer is flat). */
function declarationsOf(selector: string): string {
  const match = new RegExp(String.raw`(?:^|\n)\s*${selector}\s*\{([^}]*)\}`).exec(css);
  expect(match, `no rule for ${selector}`).not.toBeNull();
  return match![1] as string;
}

describe("safe-area insets in standalone mode (R-PI-4)", () => {
  test("the body pads all four edges with the device insets", () => {
    const body = declarationsOf("body");
    for (const side of ["top", "right", "bottom", "left"]) {
      expect(body).toContain(`env(safe-area-inset-${side}, 0px)`);
    }
    expect(body).toMatch(/padding:\s*env\(safe-area-inset-top, 0px\) env\(safe-area-inset-right, 0px\) env\(safe-area-inset-bottom, 0px\) env\(safe-area-inset-left, 0px\)/);
  });

  test("the showcase wrapper does not pad the insets a second time", () => {
    const scope = readFileSync(join(root, "src/app/muestrario/_components/ThemeScope.tsx"), "utf8");
    expect(scope).not.toContain("safe-area-inset");
  });

});
