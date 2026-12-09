// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import { decodeLatin9 } from "./decode";
import { parseSquad } from "./parse-squad";

const fixture = (name: string) =>
  decodeLatin9(new Uint8Array(readFileSync(join(__dirname, "__fixtures__", name))));

function teamPage(playersTable: string, name = 'C.D. EJEMPLO "B"'): string {
  return (
    `<html><body><div class="row"><span class="la_roja_regular_titulo1">${name}</span></div>` +
    `${playersTable}<table class="table table-striped table-bordered"><thead><tr><th>Técnicos (1)</th></tr></thead>` +
    "<tr><td> Staff 01&nbsp; </td></tr></table></body></html>"
  );
}

const playersTable = (rows: string) =>
  `<table class="table table-striped table-hover table-bordered"><thead><tr><th>Jugadores (n)</th></tr></thead>${rows}</table>`;

describe("parseSquad on the anonymized team fixture (TI-4)", () => {
  const squad = parseSquad(fixture("team.html"));

  test("reads the team name as shown, club name included", () => {
    expect(squad.teamName).toBe('C.D. MEDINA LAUXA "B"');
  });

  test("returns the 11 players in page order with only name and shirtNumber", () => {
    expect(squad.players.map((player) => player.name)).toEqual(
      Array.from({ length: 11 }, (_unused, index) => `Player ${String(index + 1).padStart(2, "0")}`),
    );
    for (const player of squad.players) expect(Object.keys(player).sort()).toEqual(["name", "shirtNumber"]);
  });

  test("the page shows no shirt numbers, so every number is null (TI-2 S2)", () => {
    expect(squad.players.every((player) => player.shirtNumber === null)).toBe(true);
  });

  test("never extracts technicians or delegates (rule 11)", () => {
    expect(JSON.stringify(squad)).not.toMatch(/Staff/);
  });

  test("the result is plain data with no HTML", () => {
    expect(JSON.stringify(squad)).not.toMatch(/<|&nbsp;|&[a-z]+;/);
  });
});

describe("parseSquad structure handling (TI-4, TI-6)", () => {
  test("trims, collapses whitespace, ignores empty rows and duplicates, keeps order and accents", () => {
    const html = teamPage(
      playersTable(
        "<tr><td> Ñúñez  Gil,&nbsp;Zacarías&nbsp; &nbsp;</td></tr>" +
          "<tr><td>   &nbsp; </td></tr>" +
          "<tr><td>Ana Pérez</td></tr>" +
          "<tr><td>Ñúñez Gil, Zacarías</td></tr>",
      ),
    );
    expect(parseSquad(html).players).toEqual([
      { name: "Ñúñez Gil, Zacarías", shirtNumber: null },
      { name: "Ana Pérez", shirtNumber: null },
    ]);
  });

  test("a squad with the table but no players is empty, not an error", () => {
    expect(parseSquad(teamPage(playersTable(""))).players).toEqual([]);
  });

  test("finds the players table by its header, not by position", () => {
    const html =
      '<html><body><span class="la_roja_regular_titulo1">Club</span>' +
      '<table><thead><tr><th>Delegados (1)</th></tr></thead><tr><td>Staff 01</td></tr></table>' +
      playersTable("<tr><td>Player 01</td></tr>") +
      "</body></html>";
    expect(parseSquad(html).players).toEqual([{ name: "Player 01", shirtNumber: null }]);
  });

  test.each([
    ["a maintenance page", "<html><body><h1>Sitio en mantenimiento</h1></body></html>"],
    ["a page without the players table", '<html><body><span class="la_roja_regular_titulo1">Club</span></body></html>'],
    ["a page without a team name", `<html><body>${playersTable("<tr><td>Player 01</td></tr>")}</body></html>`],
  ])("%s raises unexpected-page instead of returning data", (_name, html) => {
    let caught: unknown;
    try {
      parseSquad(html);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ImporterError);
    expect((caught as ImporterError).reason).toBe("unexpected-page");
    expect((caught as ImporterError).message).toMatch(/use manual entry$/);
  });
});
