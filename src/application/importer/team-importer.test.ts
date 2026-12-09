// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import * as importerModule from "./team-importer";
import {
  ImporterError,
  type ImportedPlayer,
  type ImportedSquad,
  type SourceRef,
  type TeamImportSource,
} from "./team-importer";

describe("team importer port (TI-1, TI-2)", () => {
  test("TI-1 runtime exports are only the ImporterError class", () => {
    expect(Object.keys(importerModule)).toEqual(["ImporterError"]);
  });

  test("TI-1 ImporterError carries a reason and a manual-entry message", () => {
    const error = new ImporterError("blocked", "RFAF blocked the request; use manual entry");
    expect(error).toBeInstanceOf(Error);
    expect(error.reason).toBe("blocked");
    expect(error.message).toBe("RFAF blocked the request; use manual entry");
    expect(error.name).toBe("ImporterError");
  });

  test("TI-2 a player may have a null shirt number and the squad has only minimal keys", () => {
    const ref = "opaque-1" as SourceRef;
    const player: ImportedPlayer = { name: "Player 01", shirtNumber: null };
    const squad: ImportedSquad = { teamRef: ref, teamName: "Team", players: [player] };
    expect(Object.keys(squad).sort()).toEqual(["players", "teamName", "teamRef"]);
    expect(Object.keys(squad.players[0] ?? {}).sort()).toEqual(["name", "shirtNumber"]);
    expect(squad.players[0]?.shirtNumber).toBeNull();
  });
});

describe("team importer port after D-28 (no navigation)", () => {
  const source = readFileSync(join(__dirname, "team-importer.ts"), "utf8");

  test("the port has no listing or navigation capability", () => {
    expect(source).not.toMatch(/listChildren|ImportedOption/);
    expect(source).toMatch(/importTeam\(source: TeamImportSource\)/);
  });

  test("the source carries the two URLs as opaque strings", () => {
    const value: TeamImportSource = { calendarUrl: "https://example.test/c", teamUrl: "https://example.test/t" };
    expect(Object.keys(value).sort()).toEqual(["calendarUrl", "teamUrl"]);
  });
});
