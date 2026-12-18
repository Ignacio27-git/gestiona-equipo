import { describe, expect, it } from "vitest";

import type { ImportedFixture, ImportedPlayer } from "./team-importer";
import { buildImportPayload, cleanText, MAX_TEXT_LENGTH } from "./import-payload";

const fixture = (overrides: Partial<ImportedFixture> = {}): ImportedFixture => ({
  round: 1,
  date: "2026-10-04",
  time: "10:00",
  opponent: "Rival CF",
  isHome: true,
  ...overrides,
});

describe("cleanText", () => {
  it("collapses whitespace runs and trims, keeping case and accents", () => {
    expect(cleanText("  José \t  PÉREZ \n")).toBe("José PÉREZ");
    expect(cleanText("Ana")).toBe("Ana");
  });

  it("truncates to 60 code points, never splitting a pair, and trims the end (RI-8)", () => {
    expect(MAX_TEXT_LENGTH).toBe(60);
    expect(cleanText("a".repeat(75))).toBe("a".repeat(60));
    // 59 letters + one astral character + more: the astral character is kept whole at position 60.
    expect(cleanText(`${"b".repeat(59)}😀tail`)).toBe(`${"b".repeat(59)}😀`);
    // The cut lands after a space: the stored value must not end with it.
    expect(cleanText(`${"c".repeat(59)} dddd`)).toBe("c".repeat(59));
  });

  it("returns an empty string for blank input", () => {
    expect(cleanText("  \n ")).toBe("");
  });
});

describe("buildImportPayload", () => {
  it("keeps the page order of players, with names only (no number leaks)", () => {
    const players: ImportedPlayer[] = [
      { name: "  Lucía   Ejemplo ", shirtNumber: 7 },
      { name: "Marta Ejemplo", shirtNumber: null },
    ];

    const payload = buildImportPayload(players, []);

    expect(payload.players).toEqual([
      { name: "Lucía Ejemplo", sourceRef: "p:lucia ejemplo" },
      { name: "Marta Ejemplo", sourceRef: "p:marta ejemplo" },
    ]);
  });

  it("maps fixtures and counts the ones without a date instead of importing them (RI-7)", () => {
    const payload = buildImportPayload(
      [],
      [
        fixture({ opponent: "Uno", isHome: true, date: "2026-10-04" }),
        fixture({ opponent: "Sin fecha", date: null, round: 2 }),
        fixture({ opponent: "Tres", isHome: false, date: "2026-10-11", round: 3 }),
      ],
    );

    expect(payload.matches).toEqual([
      { opponent: "Uno", isHome: true, date: "2026-10-04", round: 1, sourceRef: "m:1:h:uno" },
      { opponent: "Tres", isHome: false, date: "2026-10-11", round: 3, sourceRef: "m:3:a:tres" },
    ]);
    expect(payload.fixturesWithoutDate).toBe(1);
  });

  it("reports zero missing dates when every fixture has one", () => {
    expect(buildImportPayload([], [fixture(), fixture({ opponent: "Otro" })]).fixturesWithoutDate).toBe(0);
  });

  it("keeps rounds 1..99 and turns anything else into null (RI-9)", () => {
    const rounds = [1, 99, 0, 100, -3, 2.5, null].map((round, index) =>
      fixture({ opponent: `R${index}`, round }),
    );

    const payload = buildImportPayload([], rounds);

    expect(payload.matches.map((match) => match.round)).toEqual([1, 99, null, null, null, null, null]);
  });

  it("derives the source refs from the cleaned names and gives a match without a valid round no ref (RR-12)", () => {
    const payload = buildImportPayload(
      [{ name: "  JOSE   PEREZ ", shirtNumber: 9 }],
      [fixture({ opponent: "  PEÑA   Rápida ", round: 4 }), fixture({ opponent: "Sin ronda", round: null }), fixture({ opponent: "Fuera", round: 100 })],
    );

    expect(payload.players).toEqual([{ name: "JOSE PEREZ", sourceRef: "p:jose perez" }]);
    expect(payload.matches.map((match) => match.sourceRef)).toEqual(["m:4:h:pena rapida", null, null]);
  });

  it("truncates long opponents and players to 60 characters before they leave the use case (RI-8)", () => {
    const payload = buildImportPayload([{ name: "p".repeat(75), shirtNumber: null }], [fixture({ opponent: "o".repeat(75) })]);

    expect(payload.players[0]?.name).toBe("p".repeat(60));
    expect(payload.matches[0]?.opponent).toBe("o".repeat(60));
  });

  it("drops players and fixtures whose name is blank instead of failing the whole import", () => {
    const payload = buildImportPayload(
      [{ name: "   ", shirtNumber: null }, { name: "Ana", shirtNumber: null }],
      [fixture({ opponent: "  " }), fixture({ opponent: "Real" })],
    );

    expect(payload.players).toEqual([{ name: "Ana", sourceRef: "p:ana" }]);
    expect(payload.matches.map((match) => match.opponent)).toEqual(["Real"]);
  });

  it("counts the blank players and blank-opponent fixtures it drops, so they show as skipped", () => {
    const payload = buildImportPayload(
      [{ name: "   ", shirtNumber: null }, { name: "", shirtNumber: null }, { name: "Ana", shirtNumber: null }],
      [fixture({ opponent: "  " }), fixture({ opponent: "Real" }), fixture({ opponent: "", date: null })],
    );

    expect(payload.blankPlayers).toBe(2);
    expect(payload.blankMatches).toBe(1);
    // A fixture with no date is counted as missing date only, never twice.
    expect(payload.fixturesWithoutDate).toBe(1);
  });

  it("reports zero blank rows when every name is filled", () => {
    const payload = buildImportPayload([{ name: "Ana", shirtNumber: null }], [fixture({ opponent: "Real" })]);

    expect(payload.blankPlayers).toBe(0);
    expect(payload.blankMatches).toBe(0);
  });
});
