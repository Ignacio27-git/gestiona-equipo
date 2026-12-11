import { describe, expect, it } from "vitest";

import { formatClock } from "./format-clock";

describe("formatClock", () => {
  it.each([
    [0, "00:00"],
    [59, "00:59"],
    [60, "01:00"],
    [750, "12:30"],
    [3599, "59:59"],
    [3600, "60:00"],
    [6125, "102:05"],
  ])("writes %s seconds as %s", (seconds, text) => {
    expect(formatClock(seconds)).toBe(text);
  });

  it("never shows a negative or fractional time", () => {
    expect(formatClock(-5)).toBe("00:00");
    expect(formatClock(75.9)).toBe("01:15");
  });
});
