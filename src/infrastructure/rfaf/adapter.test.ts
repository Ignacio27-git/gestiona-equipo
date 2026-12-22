// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, expectTypeOf, test, vi } from "vitest";

import { ImporterError, type TeamImporter, type TeamImportSource } from "@/application/importer/team-importer";

import { createRfafTeamImporter } from "./adapter";
import type { FetchLike } from "./client";
import { parseCalendar } from "./parse-calendar";
import type { RfafTraceEvent } from "./trace";

const CALENDAR_URL =
  "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9";
const TEAM_URL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796";
const SOURCE: TeamImportSource = { calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL };

const fixtureBytes = (name: string) => new Uint8Array(readFileSync(join(__dirname, "__fixtures__", name)));

function setup(
  route?: (url: URL) => Response | Promise<Response>,
  contact: string | null = "club@example.test",
  onTrace?: (event: RfafTraceEvent) => void,
) {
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
    onTrace,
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

describe("RID-2 parser failure trace events", () => {
  const TEAM_PAGE = (title: string, span: string, table: string) =>
    `<html><head><title>${title}</title></head><body>${span}${table}</body></html>`;
  const SPAN = '<span class="la_roja_regular_titulo1">Equipo Prueba</span>';
  const PLAYERS = "<table><tr><th>Jugadores</th></tr><tr><td>Jugador Secreto</td></tr></table>";
  const html = (body: string) => new Response(body);
  const parseEvents = (events: RfafTraceEvent[]) => events.filter((event) => event.kind === "parse");

  function failing(route: (url: URL) => Response) {
    const events: RfafTraceEvent[] = [];
    const { importer } = setup(route, undefined, (event) => events.push(event));
    return { events, importer };
  }

  test("S1 a squad page without the team name span emits one squad event and rethrows unexpected-page", async () => {
    const { events, importer } = failing(() => html(TEAM_PAGE("Mantenimiento", "", PLAYERS)));
    const error = await failureOf(importer.importTeam(SOURCE));
    expect(error.reason).toBe("unexpected-page");
    expect(parseEvents(events)).toEqual([
      {
        kind: "parse",
        parser: "squad",
        reason: "unexpected-page",
        title: "Mantenimiento",
        markers: { tables: 1, forms: 0, passwordInputs: 0, teamNameSpan: false, playersTable: true, jornadaTables: 0 },
      },
    ]);
  });

  test("S2 a squad page without the Jugadores table reports playersTable false", async () => {
    const { events, importer } = failing(() => html(TEAM_PAGE("Equipo", SPAN, "<table><tr><th>Otros</th></tr></table>")));
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
    expect(parseEvents(events)).toMatchObject([
      { parser: "squad", markers: { teamNameSpan: true, playersTable: false, tables: 1 } },
    ]);
  });

  test("S3 a calendar without matchday tables emits a calendar event with jornadaTables 0", async () => {
    const { events, importer } = failing((url) =>
      url.pathname.endsWith("NFG_VisEquipos")
        ? html(TEAM_PAGE("Equipo", SPAN, PLAYERS))
        : html("<html><head><title>Calendario</title></head><body><table><tr><th>Otra cosa</th></tr></table></body></html>"),
    );
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
    expect(parseEvents(events)).toEqual([
      {
        kind: "parse",
        parser: "calendar",
        reason: "unexpected-page",
        title: "Calendario",
        markers: { tables: 1, forms: 0, passwordInputs: 0, teamNameSpan: false, playersTable: false, jornadaTables: 0 },
      },
    ]);
  });

  test("S4 a team that is absent from the calendar emits a fixtures event with the round and match counts", async () => {
    const calendar = readFileSync(join(__dirname, "__fixtures__", "calendar.html"), "latin1");
    const rounds = parseCalendar(calendar);
    const matches = rounds.reduce((total, round) => total + round.matches.length, 0);
    const { events, importer } = failing((url) =>
      url.pathname.endsWith("NFG_VisEquipos") ? html(TEAM_PAGE("Equipo", SPAN, PLAYERS)) : new Response(fixtureBytes("calendar.html")),
    );
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
    const [event] = parseEvents(events);
    expect(parseEvents(events)).toHaveLength(1);
    expect(event).toMatchObject({ parser: "fixtures", rounds: rounds.length, matches });
    expect(event).toMatchObject({ markers: { jornadaTables: rounds.length } });
  });

  test("S5 a login-like page shows a password input and no tables", async () => {
    const { events, importer } = failing(() =>
      html('<html><head><title>Acceso</title></head><body><form><input type="password" name="clave"></form></body></html>'),
    );
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
    expect(parseEvents(events)).toMatchObject([
      { parser: "squad", title: "Acceso", markers: { passwordInputs: 1, forms: 1, tables: 0 } },
    ]);
  });

  test("a calendar title that carries the team name is redacted to [team]", async () => {
    const { events, importer } = failing((url) =>
      url.pathname.endsWith("NFG_VisEquipos")
        ? html(TEAM_PAGE("Equipo", SPAN, PLAYERS))
        : html("<html><head><title>Calendario de EQUIPO   prueba - RFAF</title></head><body></body></html>"),
    );
    await failureOf(importer.importTeam(SOURCE));
    expect(parseEvents(events)).toMatchObject([{ parser: "calendar", title: "Calendario de [team] - RFAF" }]);
  });

  test("S6 a successful import emits hop events only, and no parse event", async () => {
    const events: RfafTraceEvent[] = [];
    const { importer } = setup(undefined, undefined, (event) => events.push(event));
    await importer.importTeam(SOURCE);
    expect(events.map((event) => event.kind)).toEqual(["hop", "hop"]);
  });

  test("RID-3 S1 no player, team or opponent name, and no seed id, appears in any event of a failed import", async () => {
    const calendar = parseCalendar(readFileSync(join(__dirname, "__fixtures__", "calendar.html"), "latin1"));
    const first = calendar[0]?.matches[0];
    expect(first?.home).toBeTruthy();
    const events: RfafTraceEvent[] = [];
    const { importer } = setup(
      (url) =>
        url.pathname.endsWith("NFG_VisEquipos")
          ? html(TEAM_PAGE("Equipo", SPAN, PLAYERS))
          : new Response(fixtureBytes("calendar.html")),
      undefined,
      (event) => events.push(event),
    );
    await failureOf(importer.importTeam(SOURCE));
    const serialized = JSON.stringify(events);
    expect(events.length).toBeGreaterThan(2);
    for (const leak of ["Jugador Secreto", "Equipo Prueba", first?.home, first?.away, "45111796", "1000119"]) {
      expect(serialized).not.toContain(leak as string);
    }
  });

  test("RID-9 S4 without onTrace the failure is the same error as before", async () => {
    const { importer } = setup(() => html(TEAM_PAGE("Mantenimiento", "", PLAYERS)));
    const error = await failureOf(importer.importTeam(SOURCE));
    expect(error.reason).toBe("unexpected-page");
    expect(error.message).toMatch(/use manual entry$/);
  });

  test("RID-9 a throwing onTrace leaves the import result and error untouched", async () => {
    const throwing = () => {
      throw new Error("sink exploded");
    };
    const ok = setup(undefined, undefined, throwing);
    expect((await ok.importer.importTeam(SOURCE)).squad.players).toHaveLength(11);
    const bad = setup(() => html(TEAM_PAGE("Mantenimiento", "", PLAYERS)), undefined, throwing);
    expect((await failureOf(bad.importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
  });
});

describe("the session repeat of an empty 200 with a cookie (D-54), seen from the importer", () => {
  const emptyWithCookie = () =>
    new Response(new Uint8Array(0), { status: 200, headers: { "Set-Cookie": "SID=abc; Path=/" } });

  test("an empty first answer for the team page is requested again, then the calendar follows", async () => {
    let teamAnswers = 0;
    const { importer, urls, sleeps } = setup((url) => {
      if (url.pathname.endsWith("NFG_VisEquipos")) {
        teamAnswers += 1;
        return teamAnswers === 1 ? emptyWithCookie() : new Response(fixtureBytes("team.html"));
      }
      return new Response(fixtureBytes("calendar.html"));
    });
    const { squad } = await importer.importTeam(SOURCE);
    expect(squad.players).toHaveLength(11);
    expect(urls).toEqual([TEAM_URL, TEAM_URL, CALENDAR_URL]);
    expect(sleeps).toEqual([3000, 3000]);
    expect(importer.requestCount()).toBe(3);
  });

  test("two empty answers in a row end as unexpected-page after exactly two requests", async () => {
    const { importer, urls } = setup(() => emptyWithCookie());
    expect((await failureOf(importer.importTeam(SOURCE))).reason).toBe("unexpected-page");
    expect(urls).toEqual([TEAM_URL, TEAM_URL]);
    expect(importer.requestCount()).toBe(2);
  });
});
