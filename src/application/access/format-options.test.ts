import { describe, expect, it } from "vitest";

import { formatLabel, formatOptions, playersOnFieldLabel, playersOnFieldOptions } from "@/application/access/format-options";
import { getFormatPreset } from "@/domain/team";

describe("formatLabel", () => {
  it("spells players, periods and minutes", () => {
    expect(formatLabel(getFormatPreset("F7"))).toBe("Fútbol 7 · 2 × 30 min");
    expect(formatLabel(getFormatPreset("F11"))).toBe("Fútbol 11 · 2 × 45 min");
  });
});

describe("playersOnFieldLabel", () => {
  it.each([7, 8, 11])("labels the team size %i as Fútbol N", (n) => {
    expect(playersOnFieldLabel(n)).toBe(`Fútbol ${n}`);
  });

  it("is the first part of the format label", () => {
    expect(formatLabel(getFormatPreset("F8"))).toBe(`${playersOnFieldLabel(8)} · 2 × 30 min`);
  });
});

describe("playersOnFieldOptions", () => {
  it("offers 7, 8 and 11 in order with their labels", () => {
    expect(playersOnFieldOptions()).toEqual([
      { value: 7, label: "Fútbol 7" },
      { value: 8, label: "Fútbol 8" },
      { value: 11, label: "Fútbol 11" },
    ]);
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
