import { describe, expect, it } from "vitest";
import { FORMAT_BOUNDS, PLAYERS_ON_FIELD_OPTIONS, validateMatchFormat, type MatchFormat } from "./match-format";
import { FORMAT_PRESETS } from "./presets";

const base: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 30,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

function withField(field: "playersOnField" | "periods" | "periodMinutes", value: unknown): MatchFormat {
  return { ...base, [field]: value } as MatchFormat;
}

function errorsOf(format: unknown) {
  const result = validateMatchFormat(format as MatchFormat);
  if (result.ok) throw new Error("expected validation failure");
  return result.error;
}

describe("validateMatchFormat numeric fields", () => {
  const cases = [
    ["periods", 1, 4],
    ["periodMinutes", 1, 60],
  ] as const;

  describe.each(cases)("%s bounds %i-%i", (field, min, max) => {
    it.each([min, max])("accepts boundary value %i", (value) => {
      const result = validateMatchFormat(withField(field, value));
      expect(result).toEqual({ ok: true, value: withField(field, value) });
    });

    it.each([min - 1, max + 1, -1])("rejects %i as out-of-range with min and max", (value) => {
      expect(errorsOf(withField(field, value))).toEqual([{ field, code: "out-of-range", min, max }]);
    });

    it.each([22.5, Number.NaN, Number.POSITIVE_INFINITY, "7", undefined, null])(
      "rejects %s as not-integer without a range check",
      (value) => {
        expect(errorsOf(withField(field, value))).toEqual([{ field, code: "not-integer" }]);
      },
    );
  });

  it("exposes the bounds as the single source of truth", () => {
    expect(FORMAT_BOUNDS).not.toHaveProperty("playersOnField");
    expect(FORMAT_BOUNDS.periods).toEqual({ min: 1, max: 4 });
    expect(FORMAT_BOUNDS.periodMinutes).toEqual({ min: 1, max: 60 });
    expect(FORMAT_BOUNDS.maxSubstitutions).toEqual({ min: 1 });
  });

  it("collects every error instead of stopping at the first", () => {
    const errors = errorsOf({ ...base, playersOnField: 9, periods: 0, periodMinutes: 61 });
    expect(errors).toEqual([
      { field: "playersOnField", code: "not-allowed", allowed: [7, 8, 11] },
      { field: "periods", code: "out-of-range", min: 1, max: 4 },
      { field: "periodMinutes", code: "out-of-range", min: 1, max: 60 },
    ]);
  });

  it("does not mutate the input and returns a new object", () => {
    const input = Object.freeze({ ...base, substitutions: Object.freeze({ ...base.substitutions }) });
    const result = validateMatchFormat(input);
    if (!result.ok) throw new Error("expected ok");
    expect(result.value).toEqual(base);
    expect(result.value).not.toBe(input);
    expect(result.value.substitutions).not.toBe(input.substitutions);
  });
});

describe("validateMatchFormat playersOnField allowed set", () => {
  it("exposes the allowed players on field as the single source of truth", () => {
    expect(PLAYERS_ON_FIELD_OPTIONS).toEqual([7, 8, 11]);
  });

  it.each([7, 8, 11])("accepts %i and returns it unchanged", (value) => {
    expect(validateMatchFormat(withField("playersOnField", value))).toEqual({
      ok: true,
      value: withField("playersOnField", value),
    });
  });

  it.each([0, 1, 6, 9, 10, 12, -1])("rejects %i as not-allowed with the allowed values and no other error", (value) => {
    expect(errorsOf(withField("playersOnField", value))).toEqual([
      { field: "playersOnField", code: "not-allowed", allowed: [7, 8, 11] },
    ]);
  });

  it.each([7.5, Number.NaN, Number.POSITIVE_INFINITY, "7", null, undefined])(
    "rejects %s as not-integer without throwing",
    (value) => {
      expect(errorsOf(withField("playersOnField", value))).toEqual([{ field: "playersOnField", code: "not-integer" }]);
    },
  );

  it("reports no playersOnField error when only the substitutions are invalid", () => {
    const errors = errorsOf({ ...base, playersOnField: 11, substitutions: { reentry: "yes", maxSubstitutions: { kind: "unlimited" } } });
    expect(errors.map((e) => e.field)).toEqual(["substitutions.reentry"]);
  });

  it.each(Object.values(FORMAT_PRESETS))("accepts the preset with $playersOnField players", (preset) => {
    expect(validateMatchFormat(preset).ok).toBe(true);
  });
});

function withSubstitutions(substitutions: unknown): MatchFormat {
  return { ...base, substitutions } as MatchFormat;
}

describe("validateMatchFormat substitution rules", () => {
  it.each([1, 5, 1000])("accepts a limited maximum of %i (no upper bound)", (max) => {
    const format = withSubstitutions({ reentry: true, maxSubstitutions: { kind: "limited", max } });
    expect(validateMatchFormat(format)).toEqual({ ok: true, value: format });
  });

  it.each([0, -3])("rejects limited max %i as out-of-range with min 1 and no max", (max) => {
    const format = withSubstitutions({ reentry: true, maxSubstitutions: { kind: "limited", max } });
    expect(errorsOf(format)).toEqual([
      { field: "substitutions.maxSubstitutions", code: "out-of-range", min: 1 },
    ]);
  });

  it.each([2.5, "3", undefined, Number.NaN])("rejects limited max %s as not-integer", (max) => {
    const format = withSubstitutions({ reentry: true, maxSubstitutions: { kind: "limited", max } });
    expect(errorsOf(format)).toEqual([
      { field: "substitutions.maxSubstitutions", code: "not-integer" },
    ]);
  });

  it("accepts unset and keeps it distinct from unlimited (unset means no substitution-limit warnings downstream)", () => {
    const format = withSubstitutions({ reentry: false, maxSubstitutions: { kind: "unset" } });
    const result = validateMatchFormat(format);
    if (!result.ok) throw new Error("expected ok");
    expect(result.value.substitutions.maxSubstitutions).toEqual({ kind: "unset" });
    expect(result.value.substitutions.maxSubstitutions).not.toEqual({ kind: "unlimited" });
  });

  it.each([{ kind: "foo" }, "limited", null, undefined])("rejects limit %j as unknown-kind", (limit) => {
    const format = withSubstitutions({ reentry: true, maxSubstitutions: limit });
    expect(errorsOf(format)).toEqual([
      { field: "substitutions.maxSubstitutions", code: "unknown-kind" },
    ]);
  });

  it.each(["yes", 1, undefined])("rejects reentry %j as not-boolean", (reentry) => {
    const format = withSubstitutions({ reentry, maxSubstitutions: { kind: "unlimited" } });
    expect(errorsOf(format)).toEqual([{ field: "substitutions.reentry", code: "not-boolean" }]);
  });

  it("reports substitution errors together with numeric errors", () => {
    const format = {
      ...base,
      periods: 9,
      substitutions: { reentry: "yes", maxSubstitutions: { kind: "limited", max: 0 } },
    };
    expect(errorsOf(format).map((e) => e.field)).toEqual([
      "periods",
      "substitutions.reentry",
      "substitutions.maxSubstitutions",
    ]);
  });

  it("copies the limit so the result does not alias the input", () => {
    const limit = { kind: "limited", max: 3 } as const;
    const result = validateMatchFormat(withSubstitutions({ reentry: true, maxSubstitutions: limit }));
    if (!result.ok) throw new Error("expected ok");
    expect(result.value.substitutions.maxSubstitutions).toEqual(limit);
    expect(result.value.substitutions.maxSubstitutions).not.toBe(limit);
  });
});
