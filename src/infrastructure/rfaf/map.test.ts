// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import { decodeLatin9 } from "./decode";
import { toFixtures } from "./map";
import { parseCalendar, type CalendarRound } from "./parse-calendar";

const rounds: CalendarRound[] = [
  { round: 1, date: "2026-10-04", matches: [{ home: 'C.D. Ejemplo "B"', away: "Rival Uno" }] },
  { round: 2, date: "2026-10-18", matches: [{ home: "Rival Dos", away: 'C.D. EJEMPLO "B"' }] },
  { round: 3, date: null, matches: [{ home: "Rival Tres", away: "Otro" }, { home: 'c.d. ejemplo “b”', away: "Descansa" }] },
  { round: 4, date: "2026-11-01", matches: [{ home: "Descansa", away: 'C.D. Ejemplo "B"' }] },
  { round: 5, date: "2026-11-08", matches: [{ home: "Ñandú FC", away: "Pérez CF" }, { home: 'C.D. Ejemplo "B"', away: "Peña FC" }] },
];

describe("toFixtures (TI-5)", () => {
  test("keeps only the team's matches in page order, with home or away, opponent and ISO date", () => {
    expect(toFixtures(rounds, 'C.D. Ejemplo "B"')).toEqual([
      { round: 1, date: "2026-10-04", time: null, opponent: "Rival Uno", isHome: true },
      { round: 2, date: "2026-10-18", time: null, opponent: "Rival Dos", isHome: false },
      { round: 5, date: "2026-11-08", time: null, opponent: "Peña FC", isHome: true },
    ]);
  });

  test("a rest round is omitted consistently, wherever the team sits", () => {
    const result = toFixtures(rounds, 'C.D. Ejemplo "B"');
    expect(result.map((fixture) => fixture.round)).toEqual([1, 2, 5]);
  });

  test("matches the team name ignoring case, accents and typographic quotes", () => {
    expect(toFixtures(rounds, "c.d. ejemplo “b”")).toHaveLength(3);
  });

  test("a match without a date keeps a null date and never invents one", () => {
    const withoutDate: CalendarRound[] = [{ round: 7, date: null, matches: [{ home: "Mi Equipo", away: "Rival" }] }];
    expect(toFixtures(withoutDate, "Mi Equipo")).toEqual([
      { round: 7, date: null, time: null, opponent: "Rival", isHome: true },
    ]);
  });

  test("a team that never appears means the page is not what we expect: unexpected-page", () => {
    let caught: unknown;
    try {
      toFixtures(rounds, "Equipo Desconocido");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ImporterError);
    expect((caught as ImporterError).reason).toBe("unexpected-page");
    expect((caught as ImporterError).message).toMatch(/use manual entry$/);
  });
});

describe("toFixtures on the anonymized calendar fixture", () => {
  const html = decodeLatin9(new Uint8Array(readFileSync(join(__dirname, "__fixtures__", "calendar.html"))));
  const fixtures = toFixtures(parseCalendar(html), 'C.D. MEDINA LAUXA "B"');

  test("24 matches over 26 matchdays: the two rest rounds are omitted", () => {
    expect(fixtures).toHaveLength(24);
    expect(new Set(fixtures.map((fixture) => fixture.round)).size).toBe(24);
  });

  test("first fixtures: home on matchday 1, away on matchday 2, dates from the headers", () => {
    expect(fixtures[0]).toEqual({
      round: 1,
      date: "2026-10-04",
      time: null,
      opponent: "CLUB DE FÚTBOL IMPERIO DE ALBOLOTE",
      isHome: true,
    });
    expect(fixtures[1]).toMatchObject({ round: 2, isHome: false, opponent: "GRANADA C.F. S.A.D." });
  });

  test("exact keys and no rest entry as opponent", () => {
    for (const fixture of fixtures) {
      expect(Object.keys(fixture).sort()).toEqual(["date", "isHome", "opponent", "round", "time"]);
      expect(fixture.opponent).not.toBe("Descansa");
      expect(fixture.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
