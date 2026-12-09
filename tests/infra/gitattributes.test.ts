// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readRepoFile } from "./helpers/repo";

describe(".gitattributes", () => {
  test("RFAF fixtures keep their exact ISO-8859-15 bytes (no EOL conversion)", () => {
    const rules = readRepoFile(".gitattributes")
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/\s+/g, " "));
    expect(rules).toContain("src/infrastructure/rfaf/__fixtures__/** -text");
  });
});
