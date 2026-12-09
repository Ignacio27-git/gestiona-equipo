import { describe, expect, test } from "vitest";

import { nextTheme, parseTheme } from "@/app/muestrario/_lib/theme";

describe("parseTheme", () => {
  test.each(["light", "dark", "auto"] as const)("accepts %s", (value) => {
    expect(parseTheme(value)).toBe(value);
  });

  test.each([undefined, "", "bogus", "LIGHT", ["dark", "light"]])("treats %j as auto", (value) => {
    expect(parseTheme(value)).toBe("auto");
  });
});

describe("nextTheme", () => {
  test("cycles auto -> light -> dark -> auto", () => {
    expect(nextTheme("auto")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("auto");
  });
});
