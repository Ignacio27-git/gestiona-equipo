import { describe, expect, it } from "vitest";

import type { FieldError } from "@/domain/shared/field-error";
import { getFormatPreset } from "@/domain/team";

import { createMatch, validateLocalDate, validateLocalTime } from "./match";

const ID = "6f0c1d2e-3a4b-4c5d-8e9f-0a1b2c3d4e5f";
const TEAM = "11111111-1111-4111-8111-111111111111";
const format = getFormatPreset("F7");

type Input = Parameters<typeof createMatch>[0];

const base: Input = { id: ID, teamId: TEAM, opponent: "Atletico", isHome: true, date: "2026-12-20", format };

function matchOf(input: Partial<Input> = {}) {
  const result = createMatch({ ...base, ...input });
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.value;
}

function errorsOf(input: Partial<Input> | Record<string, unknown>): readonly FieldError[] {
  const result = createMatch({ ...base, ...input } as Input);
  if (result.ok) throw new Error("expected failure");
  return result.error;
}

describe("createMatch", () => {
  it("creates a match with no kit, time, round or competition (S1.1, S1.2)", () => {
    expect(matchOf()).toEqual({
      id: ID,
      teamId: TEAM,
      opponent: "Atletico",
      isHome: true,
      kitId: null,
      date: "2026-12-20",
      kickoffAt: null,
      round: null,
      competition: null,
      format,
    });
  });

  it("keeps the given kit, kickoff instant, round and competition", () => {
    const match = matchOf({
      isHome: false,
      kitId: "kit-1",
      kickoffAt: Date.UTC(2026, 11, 20, 15, 0),
      round: 7,
      competition: "  Liga  ",
    });
    expect(match).toMatchObject({
      isHome: false,
      kitId: "kit-1",
      kickoffAt: 1_797_778_800_000,
      round: 7,
      competition: "Liga",
    });
  });

  it("trims the opponent (S2.1)", () => {
    expect(matchOf({ opponent: "  Betis  " }).opponent).toBe("Betis");
  });

  it.each(["", "   "])("rejects opponent %j as required (S2.2)", (opponent) => {
    expect(errorsOf({ opponent })).toEqual([{ field: "opponent", code: "required" }]);
  });

  it("accepts an opponent of 1 and of 60 characters and rejects 61 (S2.3)", () => {
    expect(matchOf({ opponent: "B" }).opponent).toBe("B");
    expect(matchOf({ opponent: ` ${"a".repeat(60)} ` }).opponent).toBe("a".repeat(60));
    expect(errorsOf({ opponent: "a".repeat(61) })).toEqual([
      { field: "opponent", code: "out-of-range", min: 1, max: 60 },
    ]);
  });

  it("allows two matches against the same opponent on the same date (S2.4)", () => {
    const first = matchOf({ opponent: "Betis" });
    const second = matchOf({ id: "7f0c1d2e-3a4b-4c5d-8e9f-0a1b2c3d4e5f", opponent: "Betis" });
    expect([first.opponent, first.date]).toEqual([second.opponent, second.date]);
    expect(first.id).not.toBe(second.id);
  });

  it("accepts an absent round and 1, 7 and 99 (S2.5)", () => {
    expect(matchOf({ round: null }).round).toBeNull();
    expect(matchOf({ round: undefined }).round).toBeNull();
    expect(matchOf({ round: 1 }).round).toBe(1);
    expect(matchOf({ round: 7 }).round).toBe(7);
    expect(matchOf({ round: 99 }).round).toBe(99);
  });

  it.each([0, -1, 100])("rejects round %j as out of range 1..99", (round) => {
    expect(errorsOf({ round })).toEqual([{ field: "round", code: "out-of-range", min: 1, max: 99 }]);
  });

  it.each([1.5, "x", Number.NaN])("rejects round %j as not an integer", (round) => {
    expect(errorsOf({ round })).toEqual([{ field: "round", code: "not-integer" }]);
  });

  it("stores a blank competition as absent (S2.6)", () => {
    expect(matchOf({ competition: "   " }).competition).toBeNull();
    expect(matchOf({ competition: "" }).competition).toBeNull();
    expect(matchOf({ competition: " Copa " }).competition).toBe("Copa");
  });

  it("rejects a competition longer than 60 characters", () => {
    expect(errorsOf({ competition: "c".repeat(61) })).toEqual([
      { field: "competition", code: "out-of-range", min: 1, max: 60 },
    ]);
  });

  it.each(["2026-02-30", "2026-13-01", "2026-12-32", "2026-1-5", "20/12/2026", "2025-02-29"])(
    "rejects date %j as invalid (S2.7)",
    (date) => {
      expect(errorsOf({ date })).toEqual([{ field: "date", code: "invalid-date" }]);
    },
  );

  it("accepts a real leap day and rejects a missing date as required", () => {
    expect(matchOf({ date: "2028-02-29" }).date).toBe("2028-02-29");
    expect(errorsOf({ date: "" })).toEqual([{ field: "date", code: "required" }]);
  });

  it("rejects a non-boolean isHome and a blank id or team", () => {
    expect(errorsOf({ isHome: "yes" })).toEqual([{ field: "isHome", code: "not-boolean" }]);
    expect(errorsOf({ id: " " })).toEqual([{ field: "id", code: "required" }]);
    expect(errorsOf({ teamId: "" })).toEqual([{ field: "teamId", code: "required" }]);
  });

  it("rejects a non-integer kickoff instant", () => {
    expect(errorsOf({ kickoffAt: 1.5 })).toEqual([{ field: "time", code: "invalid-time" }]);
  });

  it("rejects an invalid snapshot format and reports every error together", () => {
    const badFormat = { ...format, periods: 9 };
    expect(errorsOf({ format: badFormat, opponent: "" })).toEqual([
      { field: "opponent", code: "required" },
      { field: "periods", code: "out-of-range", min: 1, max: 4 },
    ]);
  });

  it("returns a deep-frozen match whose format cannot be mutated (S9.7)", () => {
    const match = matchOf();
    expect(Object.isFrozen(match)).toBe(true);
    expect(Object.isFrozen(match.format)).toBe(true);
    expect(Object.isFrozen(match.format.substitutions)).toBe(true);
    expect(Object.isFrozen(match.format.substitutions.maxSubstitutions)).toBe(true);
  });

  it("does not freeze or alias the caller's format", () => {
    const own = { ...format };
    matchOf({ format: own });
    expect(Object.isFrozen(own)).toBe(false);
  });
});

describe("validateLocalTime", () => {
  it.each(["00:00", "09:05", "23:59"])("accepts %j", (time) => {
    expect(validateLocalTime(time)).toEqual({ ok: true, value: time });
  });

  it.each(["24:00", "12:60", "9:05", "12:5", "ab:cd", "12:00:00", ""])("rejects %j (S2.7)", (time) => {
    expect(validateLocalTime(time)).toEqual({ ok: false, error: { field: "time", code: "invalid-time" } });
  });
});

describe("validateLocalDate", () => {
  it("accepts a real date and rejects an impossible one", () => {
    expect(validateLocalDate("2026-12-20")).toEqual({ ok: true, value: "2026-12-20" });
    expect(validateLocalDate("2026-02-30")).toEqual({ ok: false, error: { field: "date", code: "invalid-date" } });
  });
});
