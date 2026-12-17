// @vitest-environment node
import { describe, expect, it } from "vitest";

import { parseFormatForm } from "@/app/equipos/[teamId]/_lib/format-form";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const BASE = { name: "Benjamín A", playersOnField: "7", periods: "2", periodMinutes: "30", limit: "unlimited", limitMax: "" };

describe("parseFormatForm", () => {
  it("reads the name, the three numbers and the unlimited rule", () => {
    expect(parseFormatForm(form({ ...BASE, reentry: "on" }))).toEqual({
      name: "Benjamín A",
      format: {
        playersOnField: 7,
        periods: 2,
        periodMinutes: 30,
        substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
      },
    });
  });

  it.each([["8", 8], ["11", 11]])("reads the radio value %s as the whole number %i", (value, expected) => {
    const parsed = parseFormatForm(form({ ...BASE, playersOnField: value }));
    expect((parsed.format as { playersOnField: number }).playersOnField).toBe(expected);
  });

  it("passes a tampered 9 on so the domain refuses it, and turns a missing choice into NaN", () => {
    const tampered = parseFormatForm(form({ ...BASE, playersOnField: "9" }));
    expect((tampered.format as { playersOnField: number }).playersOnField).toBe(9);

    const missing = parseFormatForm(form({ ...BASE, playersOnField: "" }));
    expect(Number.isNaN((missing.format as { playersOnField: number }).playersOnField)).toBe(true);
  });

  it("reads the maximum only for a limited rule and ignores it for the other two", () => {
    const limited = parseFormatForm(form({ ...BASE, limit: "limited", limitMax: "5" }));
    expect((limited.format as { substitutions: unknown }).substitutions).toEqual({ reentry: false, maxSubstitutions: { kind: "limited", max: 5 } });

    const unset = parseFormatForm(form({ ...BASE, limit: "unset", limitMax: "5" }));
    expect((unset.format as { substitutions: unknown }).substitutions).toEqual({ reentry: false, maxSubstitutions: { kind: "unset" } });

    const unlimited = parseFormatForm(form({ ...BASE, limit: "unlimited", limitMax: "5" }));
    expect((unlimited.format as { substitutions: { maxSubstitutions: unknown } }).substitutions.maxSubstitutions).toEqual({ kind: "unlimited" });
  });

  it("keeps anything that is not a whole number as NaN so the domain refuses it", () => {
    const parsed = parseFormatForm(form({ ...BASE, playersOnField: "7.5", periods: "", periodMinutes: "abc", limit: "limited", limitMax: "-1" }));
    const format = parsed.format as { playersOnField: number; periods: number; periodMinutes: number; substitutions: { maxSubstitutions: { max: number } } };
    expect(Number.isNaN(format.playersOnField)).toBe(true);
    expect(Number.isNaN(format.periods)).toBe(true);
    expect(Number.isNaN(format.periodMinutes)).toBe(true);
    expect(Number.isNaN(format.substitutions.maxSubstitutions.max)).toBe(true);
  });

  it("passes an unknown rule kind through so it is refused instead of guessed", () => {
    const parsed = parseFormatForm(form({ ...BASE, limit: "whatever" }));
    expect((parsed.format as { substitutions: { maxSubstitutions: unknown } }).substitutions.maxSubstitutions).toEqual({ kind: "whatever" });
    const missing = parseFormatForm(form({ name: "X" }));
    expect((missing.format as { substitutions: { maxSubstitutions: unknown } }).substitutions.maxSubstitutions).toEqual({ kind: "" });
  });
});
