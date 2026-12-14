import { describe, expect, it } from "vitest";

import { formatLabel, formatOptions } from "@/application/access/format-options";
import { getFormatPreset } from "@/domain/team";

describe("formatLabel", () => {
  it("spells players, periods and minutes", () => {
    expect(formatLabel(getFormatPreset("F7"))).toBe("Fútbol 7 · 2 × 30 min");
    expect(formatLabel(getFormatPreset("F11"))).toBe("Fútbol 11 · 2 × 45 min");
  });
});

describe("formatOptions", () => {
  it("offers exactly the three presets, in order, with their labels", () => {
    expect(formatOptions()).toEqual([
      { id: "F7", label: "Fútbol 7 · 2 × 30 min" },
      { id: "F8", label: "Fútbol 8 · 2 × 30 min" },
      { id: "F11", label: "Fútbol 11 · 2 × 45 min" },
    ]);
  });
});
