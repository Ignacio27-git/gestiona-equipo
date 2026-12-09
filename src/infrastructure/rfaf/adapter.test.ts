// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, expectTypeOf, test, vi } from "vitest";

import { ImporterError, type TeamImporter, type TeamImportSource } from "@/application/importer/team-importer";

import { createRfafTeamImporter } from "./adapter";
import type { FetchLike } from "./client";

const CALENDAR_URL =
  "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9";
const TEAM_URL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796";
const SOURCE: TeamImportSource = { calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL };

const fixtureBytes = (name: string) => new Uint8Array(readFileSync(join(__dirname, "__fixtures__", name)));

function setup(route?: (url: URL) => Response | Promise<Response>, contact: string | null = "club@example.test") {
  let clock = 0;
  const urls: string[] = [];
  const sleeps: number[] = [];
  const fetchFake = vi.fn<FetchLike>(async (url) => {
    urls.push(url);
    const parsed = new URL(url);
    if (route) return route(parsed);
    if (parsed.pathname.endsWith("NFG_VisEquipos")) return new Response(fixtureBytes("team.html"));
    if (parsed.pathname.endsWith("NFG_VisCalendario_Vis")) return new Response(fixtureBytes("calendar.html"));
    return new Response("not found", { status: 404 });
  });
  const importer = createRfafTeamImporter({
    fetch: fetchFake,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    now: () => clock,
    contact: contact ?? undefined,
  });
  return { importer, fetchFake, urls, sleeps };
}

async function failureOf(promise: Promise<unknown>): Promise<ImporterError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ImporterError);
    return error as ImporterError;
  }
  throw new Error("expected the import to fail");
}

afterEach(() => vi.restoreAllMocks());

describe("createRfafTeamImporter on the anonymized fixtures (D-28)", () => {
  test("imports squad and fixtures from the two URLs in two requests", async () => {
    const { importer, urls, sleeps } = setup();
    const { squad, fixtures } = await importer.importTeam(SOURCE);
    expect(urls).toEqual([TEAM_URL, CALENDAR_URL]);
    expect(importer.requestCount()).toBe(2);
    expect(sleeps).toEqual([3000]);
    expect(squad.teamName).toBe('C.D. MEDINA LAUXA "B"');
    expect(squad.players).toHaveLength(11);
    expect(squad.players[0]).toEqual({ name: "Player 01", shirtNumber: null });
    expect(fixtures).toHaveLength(24);
  });

  test("the team ref is opaque and derived from the team code in the URL", async () => {
    const { importer } = setup();
    const { squad } = await importer.importTeam(SOURCE);
    expect(squad.teamRef).toBe("45111796");
    expect(Object.keys(squad).sort()).toEqual(["players", "teamName", "teamRef"]);
  });

  test("the result is plain data: JSON without HTML", async () => {
    const { importer } = setup();
    const result = await importer.importTeam(SOURCE);
    expect(JSON.stringify(result)).not.toMatch(/<[a-z]/i);
  });

  test("satisfies the TeamImporter port and exposes only importTeam and requestCount", () => {
    const { importer } = setup();
    expectTypeOf(importer).toMatchTypeOf<TeamImporter>();
    expect(Object.keys(importer).sort()).toEqual(["importTeam", "requestCount"]);
  });

  test("same-host redirect hops count as requests, as measured live (4 for 2 pages)", async () => {
    const redirected = new Set<string>();
    const { importer, fetchFake } = setup((url) => {
      if (!redirected.has(url.pathname)) {
        redirected.add(url.pathname);
        return new Response(null, { status: 302, headers: { Location: `${url.pathname}${url.search}` } });
      }
      const name = url.pathname.endsWith("NFG_VisEquipos") ? "team.html" : "calendar.html";
      return new Response(fixtureBytes(name));
    });
    await importer.importTeam(SOURCE);
    expect(importer.requestCount()).toBe(fetchFake.mock.calls.length);
    expect(importer.requestCount()).toBe(4);
  });

  test("uses only the injected fetch, never the global one (TI-8)", async () => {
    const globalFetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network must not be used"));
    const { importer } = setup();
    await importer.importTeam(SOURCE);
    expect(globalFetch).not.toHaveBeenCalled();
  });
});

describe("source validation (D-28)", () => {
  test.each([
    ["a foreign host", { ...SOURCE, teamUrl: "https://evil.test/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1" }],
    ["a lookalike host", { ...SOURCE, teamUrl: "https://www.rfaf.es.evil.test/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1" }],
    ["the bare domain without www", { ...SOURCE, teamUrl: "https://rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1" }],
    ["plain http", { ...SOURCE, calendarUrl: CALENDAR_URL.replace("https:", "http:") }],
    ["credentials in the URL", { ...SOURCE, teamUrl: TEAM_URL.replace("https://", "https://user:pw@") }],
    ["a calendar URL pointing at the team page", { ...SOURCE, calendarUrl: TEAM_URL }],
    ["a team URL pointing at the calendar page", { ...SOURCE, teamUrl: CALENDAR_URL }],
    ["another RFAF page", { ...SOURCE, teamUrl: "https://www.rfaf.es/pnfg/NPcd/NFG_LstEquipos?Codigo_Equipo=1" }],
    ["a team URL without a numeric team code", { ...SOURCE, teamUrl: TEAM_URL.replace("Codigo_Equipo=45111796", "Codigo_Equipo=abc") }],
    ["a team URL without the team code", { ...SOURCE, teamUrl: "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119" }],
    ["text that is not a URL", { ...SOURCE, calendarUrl: "not a url" }],
    ["an empty value", { ...SOURCE, teamUrl: "" }],
  ])("%s is rejected before any request", async (_name, source) => {
    const { importer, fetchFake } = setup();
    const error = await failureOf(importer.importTeam(source));
    expect(error.reason).toBe("misconfigured");
    expect(error.message).toMatch(/use manual entry$/);
    expect(fetchFake).not.toHaveBeenCalled();
    expect(importer.requestCount()).toBe(0);
  });

  test("a missing contact is rejected before any request", async () => {
    const { importer, fetchFake } = setup(undefined, null);
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("misconfigured");
    expect(fetchFake).not.toHaveBeenCalled();
  });
});

describe("failures stop the import (RP-6, TI-6)", () => {
  test("a 403 on the team page stops before the calendar is requested", async () => {
    const { importer, urls } = setup(() => new Response("no", { status: 403 }));
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("blocked");
    expect(urls).toEqual([TEAM_URL]);
    expect(importer.requestCount()).toBe(1);
  });

  test("a maintenance page answered with 200 is unexpected-page, not empty data", async () => {
    const { importer } = setup(() => new Response("<html><body>Sitio en mantenimiento</body></html>"));
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
  });

  test("a calendar that does not list the team is unexpected-page", async () => {
    const { importer } = setup((url) =>
      url.pathname.endsWith("NFG_VisEquipos")
        ? new Response(fixtureBytes("team.html"))
        : new Response(
            '<html><body><table><thead><tr><th>Jornada 1 (04-10-2026)</th></tr></thead><tr><td>A</td><td>1-0</td><td>B</td></tr></table></body></html>',
          ),
    );
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
  });
});
