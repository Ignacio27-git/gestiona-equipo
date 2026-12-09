import { describe, expect, test } from "vitest";

import { contrastRatio, luminance, parseHex } from "@/app/_design/wcag";

describe("parseHex", () => {
  test("parses a six digit hex colour", () => {
    expect(parseHex("#1e6b3b")).toEqual([30, 107, 59]);
  });

  test("expands a three digit hex colour and ignores case", () => {
    expect(parseHex("#FFF")).toEqual([255, 255, 255]);
  });

  test("rejects values that are not opaque hex colours", () => {
    expect(() => parseHex("rgba(255,255,255,.6)")).toThrow(/hex/i);
    expect(() => parseHex("#12345")).toThrow(/hex/i);
  });
});

describe("luminance", () => {
  test("is 1 for white and 0 for black", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
    expect(luminance("#000000")).toBeCloseTo(0, 5);
  });
});

describe("contrastRatio", () => {
  test("is 21 for black on white and symmetric", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 2);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 2);
  });

  test("is 1 for identical colours", () => {
    expect(contrastRatio("#1e6b3b", "#1e6b3b")).toBeCloseTo(1, 5);
  });

  test("matches the baseline measured for the design tokens", () => {
    expect(contrastRatio("#141614", "#f3f5f2")).toBeCloseTo(16.59, 1);
    expect(contrastRatio("#ffffff", "#d02727")).toBeCloseTo(5.25, 1);
    expect(contrastRatio("#1f4fd8", "#1e6b3b")).toBeCloseTo(1.0, 1);
  });
});
