import { describe, expect, it } from "vitest";
import { apportionSeconds } from "@/domain/match/apportion-seconds";

describe("apportionSeconds", () => {
  it("returns exact seconds when no period has a remainder", () => {
    expect(apportionSeconds([630_000, 630_000])).toEqual([630, 630]);
  });

  it("gives the lost second to the earlier period on equal fractions", () => {
    expect(apportionSeconds([600_600, 600_600])).toEqual([601, 600]);
  });

  it("gives the lost second to the largest fraction", () => {
    expect(apportionSeconds([600_300, 600_900])).toEqual([600, 601]);
  });

  it("can hand out more than one second", () => {
    expect(apportionSeconds([100_700, 100_700, 100_700])).toEqual([101, 101, 100]);
  });

  it("keeps the total equal to the floor of the summed milliseconds", () => {
    const parts = [333_333, 444_444, 555_555, 0];
    const result = apportionSeconds(parts);
    expect(result.reduce((sum, value) => sum + value, 0)).toBe(Math.floor(parts.reduce((s, v) => s + v, 0) / 1000));
    expect(result).toHaveLength(4);
  });

  it("handles no periods", () => {
    expect(apportionSeconds([])).toEqual([]);
  });
});
