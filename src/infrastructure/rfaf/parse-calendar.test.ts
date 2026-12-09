// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import { decodeLatin9 } from "./decode";
import { parseCalendar } from "./parse-calendar";

const fixture = (name: string) =>
  decodeLatin9(new Uint8Array(readFileSync(join(__dirname, "__fixtures__", name))));

const round = (header: string, matches: Array<[string, string]>) =>
  `<table class="table table-striped table-hover"><thead><tr><th colspan=4>${header}</th></tr></thead>` +
  matches
    .map(
      ([home, away]) =>
        `<tr><td width="47%" align=right> ${home} </td><td align=center><strong>1</strong> - <strong>2</strong></td>` +
        `<td width="47%" align=left> ${away} </td></tr>`,
    )
    .join("") +
  "</table>";

const page = (body: string) => `<html><body>${body}</body></html>`;

describe("parseCalendar on the anonymized calendar fixture (TI-5)", () => {
  const rounds = parseCalendar(fixture("calendar.html"));

  test("the page carries the whole season: 26 matchdays in order", () => {
    expect(rounds.map((entry) => entry.round)).toEqual(Array.from({ length: 26 }, (_unused, index) => index + 1));
    expect(rounds.every((entry) => entry.matches.length === 7)).toBe(true);
  });

  test("dates are ISO strings taken from the matchday header, with no clock involved", () => {
    expect(rounds[0]?.date).toBe("2026-10-04");
    expect(rounds[8]?.date).toBe("2026-12-13");
    expect(rounds[25]?.date).toBe("2027-05-23");
  });

  test("matches keep home and away club names as shown, accents included", () => {
    expect(rounds[0]?.matches[0]).toEqual({
      home: 'ARENAS DE ARMILLA CULTURA Y DEPORTE C.F. "A"',
      away: 'C.D. ATLÉTICO LA ZUBIA "B"',
    });
  });

  test("rest entries stay in the raw rounds (the mapper decides)", () => {
    expect(rounds.flatMap((entry) => entry.matches).filter((match) => match.away === "Descansa" || match.home === "Descansa")).toHaveLength(26);
  });

  test("exact keys only: no scores, no HTML", () => {
    for (const entry of rounds) {
      expect(Object.keys(entry).sort()).toEqual(["date", "matches", "round"]);
      for (const match of entry.matches) expect(Object.keys(match).sort()).toEqual(["away", "home"]);
    }
    expect(JSON.stringify(rounds)).not.toMatch(/<|&nbsp;|&[a-z]+;/);
  });
});

describe("parseCalendar structure handling (TI-5, TI-6)", () => {
  test("a matchday without a date has a null date, never an invented one", () => {
    const rounds = parseCalendar(page(round("Jornada 3", [["A", "B"]])));
    expect(rounds).toEqual([{ round: 3, date: null, matches: [{ home: "A", away: "B" }] }]);
  });

  test.each([["(31-02-2026)"], ["(00-10-2026)"], ["(15-13-2026)"], ["(xx-10-2026)"]])(
    "an impossible date %s becomes null",
    (suffix) => {
      expect(parseCalendar(page(round(`Jornada 1 <span>${suffix}</span>`, [["A", "B"]])))[0]?.date).toBeNull();
    },
  );

  test("converts dd-mm-yyyy to yyyy-mm-dd deterministically", () => {
    expect(parseCalendar(page(round("Jornada 2 <span>(18-10-2026)</span>", [["A", "B"]])))[0]?.date).toBe("2026-10-18");
  });

  test("ignores tables that are not matchdays", () => {
    const html = page(`<table><tr><td>noise</td></tr></table>${round("Jornada 1 (01-01-2027)", [["A", "B"]])}`);
    expect(parseCalendar(html)).toHaveLength(1);
  });

  test("skips rows that are not a three-cell match row", () => {
    const html = page(
      round("Jornada 1 (01-01-2027)", [["A", "B"]]).replace("</table>", "<tr><td>solo</td></tr></table>"),
    );
    expect(parseCalendar(html)[0]?.matches).toEqual([{ home: "A", away: "B" }]);
  });

  test.each([
    ["a maintenance page", "<html><body><h1>Sitio en mantenimiento</h1></body></html>"],
    ["a page with no matchday tables", page("<table><tr><td>x</td></tr></table>")],
  ])("%s raises unexpected-page", (_name, html) => {
    let caught: unknown;
    try {
      parseCalendar(html);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ImporterError);
    expect((caught as ImporterError).reason).toBe("unexpected-page");
  });
});
