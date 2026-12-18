import { describe, expect, it } from "vitest";

import { cleanText } from "./import-payload";
import { matchRef, normalizeKey, playerRef } from "./source-ref";

describe("normalizeKey (mirrors the SQL key of import_team_from_source)", () => {
  it.each([
    ["case", "JOSE PEREZ", "jose perez"],
    ["accents", "José Pérez", "jose perez"],
    ["n-tilde and c-cedilla", "Ñandú Çelik", "nandu celik"],
    ["whitespace runs and ends", "  Ana \t  López  ", "ana lopez"],
    ["a non-breaking space", "Ana López", "ana lopez"],
    ["uppercase accents", "ÁÉÍÓÚ ÀÈÌÒÙ ÄËÏÖÜ ÂÊÎÔÛ", "aeiou aeiou aeiou aeiou"],
  ])("folds %s", (_label, value, expected) => {
    expect(normalizeKey(value)).toBe(expected);
  });

  it("cuts to 60 characters before folding, so a long value keeps only its first 60", () => {
    const long = `${"a".repeat(59)}Éxtra`;
    expect(normalizeKey(long)).toBe(`${"a".repeat(59)}e`);
    expect(Array.from(normalizeKey("x".repeat(80)))).toHaveLength(60);
  });

  it("does not cut through a surrogate pair", () => {
    const value = `${"b".repeat(59)}😀tail`;
    expect(normalizeKey(value)).toBe(`${"b".repeat(59)}😀`);
  });
});

describe("playerRef", () => {
  it("gives the same ref to the same name written differently (RR-12 S2)", () => {
    expect(playerRef("JOSE  PEREZ")).toBe("p:jose perez");
    expect(playerRef("José Pérez")).toBe(playerRef("JOSE  PEREZ"));
  });

  it("gives different refs to different names", () => {
    expect(playerRef("José Pérez")).not.toBe(playerRef("José Pérez Gil"));
  });

  it("keeps the ref within the 200 characters the database accepts", () => {
    expect(Array.from(playerRef("x".repeat(500))).length).toBeLessThanOrEqual(200);
  });
});

describe("matchRef", () => {
  const fixture = { round: 3, isHome: true, opponent: "Peña  Rápida" };

  it("is round, home flag and normalized opponent (RR-12)", () => {
    expect(matchRef(fixture)).toBe("m:3:h:pena rapida");
    expect(matchRef({ ...fixture, isHome: false })).toBe("m:3:a:pena rapida");
  });

  it("does not depend on the date: the same fixture re-dated keeps its ref (S1)", () => {
    const january = { ...fixture, date: "2027-01-10" };
    const february = { ...fixture, date: "2027-02-14" };
    expect(matchRef(february)).toBe(matchRef(january));
    expect(matchRef({ ...january, round: 4 })).not.toBe(matchRef(january));
  });

  it("separates the same round and opponent by side (S3)", () => {
    expect(matchRef({ ...fixture, isHome: false })).not.toBe(matchRef(fixture));
  });

  it("is null when the fixture has no round (S4)", () => {
    expect(matchRef({ ...fixture, round: null })).toBeNull();
  });

  it("is computed on the cleaned text, so raw and cleaned opponents agree", () => {
    const raw = "  PEÑA   RÁPIDA ";
    expect(matchRef({ round: 1, isHome: true, opponent: cleanText(raw) })).toBe(
      matchRef({ round: 1, isHome: true, opponent: "Peña Rápida" }),
    );
  });

  it("stays within 200 characters", () => {
    expect(Array.from(matchRef({ round: 99, isHome: true, opponent: "y".repeat(500) }) ?? "").length).toBeLessThanOrEqual(200);
  });
});
