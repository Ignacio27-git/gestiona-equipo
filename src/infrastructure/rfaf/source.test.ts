// @vitest-environment node
import { describe, expect, test } from "vitest";

import { ImporterError, type TeamImportSource } from "@/application/importer/team-importer";

import { rfafSourceValidator } from "./index";
import { validateSource } from "./source";

const CALENDAR_URL =
  "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9";
const TEAM_URL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796";
const VALID: TeamImportSource = { calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL };

const BAD_CALENDAR: [string, string][] = [
  ["not a URL", "not a url"],
  ["empty", ""],
  ["http scheme", CALENDAR_URL.replace("https:", "http:")],
  ["bare domain", CALENDAR_URL.replace("www.rfaf.es", "rfaf.es")],
  ["subdomain", CALENDAR_URL.replace("www.rfaf.es", "x.rfaf.es")],
  ["other host", CALENDAR_URL.replace("www.rfaf.es", "evil.test")],
  ["explicit port", CALENDAR_URL.replace("www.rfaf.es", "www.rfaf.es:8443")],
  ["username", CALENDAR_URL.replace("https://", "https://user@")],
  ["user and password", CALENDAR_URL.replace("https://", "https://user:pw@")],
  ["wrong path", CALENDAR_URL.replace("NFG_VisCalendario_Vis", "NFG_Other")],
  ["trailing slash", CALENDAR_URL.replace("NFG_VisCalendario_Vis?", "NFG_VisCalendario_Vis/?")],
  ["changed case", CALENDAR_URL.replace("NFG_VisCalendario_Vis", "nfg_viscalendario_vis")],
  ["team URL in the calendar field", TEAM_URL],
];

const BAD_TEAM: [string, string][] = [
  ["not a URL", "not a url"],
  ["empty", ""],
  ["http scheme", TEAM_URL.replace("https:", "http:")],
  ["bare domain", TEAM_URL.replace("www.rfaf.es", "rfaf.es")],
  ["subdomain", TEAM_URL.replace("www.rfaf.es", "x.rfaf.es")],
  ["other host", TEAM_URL.replace("www.rfaf.es", "evil.test")],
  ["explicit port", TEAM_URL.replace("www.rfaf.es", "www.rfaf.es:8443")],
  ["username", TEAM_URL.replace("https://", "https://user@")],
  ["user and password", TEAM_URL.replace("https://", "https://user:pw@")],
  ["wrong path", TEAM_URL.replace("NFG_VisEquipos", "NFG_Other")],
  ["trailing slash", TEAM_URL.replace("NFG_VisEquipos?", "NFG_VisEquipos/?")],
  ["changed case", TEAM_URL.replace("NFG_VisEquipos", "nfg_visequipos")],
  ["calendar URL in the team field", CALENDAR_URL],
  ["missing Codigo_Equipo", "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119"],
  ["empty Codigo_Equipo", TEAM_URL.replace("Codigo_Equipo=45111796", "Codigo_Equipo=")],
  ["non-numeric Codigo_Equipo", TEAM_URL.replace("Codigo_Equipo=45111796", "Codigo_Equipo=abc")],
];

describe("rfafSourceValidator.check", () => {
  test("a valid pair is accepted and normalized without fragments", () => {
    const result = rfafSourceValidator.check({
      calendarUrl: `${CALENDAR_URL}#top`,
      teamUrl: `${TEAM_URL}#squad`,
    });
    expect(result).toEqual({ ok: true, value: { calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL } });
  });

  test.each(BAD_CALENDAR)("calendar link: %s is attributed to calendarUrl only", (_name, value) => {
    expect(rfafSourceValidator.check({ ...VALID, calendarUrl: value })).toEqual({
      ok: false,
      error: ["calendarUrl"],
    });
  });

  test.each(BAD_TEAM)("team link: %s is attributed to teamUrl only", (_name, value) => {
    expect(rfafSourceValidator.check({ ...VALID, teamUrl: value })).toEqual({
      ok: false,
      error: ["teamUrl"],
    });
  });

  test("both fields wrong are both reported", () => {
    expect(rfafSourceValidator.check({ calendarUrl: "x", teamUrl: "y" })).toEqual({
      ok: false,
      error: ["calendarUrl", "teamUrl"],
    });
  });
});

describe("validateSource parity with rfafSourceValidator", () => {
  const cases: TeamImportSource[] = [
    VALID,
    { calendarUrl: `${CALENDAR_URL}#a`, teamUrl: `${TEAM_URL}#b` },
    ...BAD_CALENDAR.map(([, calendarUrl]) => ({ ...VALID, calendarUrl })),
    ...BAD_TEAM.map(([, teamUrl]) => ({ ...VALID, teamUrl })),
  ];

  test.each(cases.map((source) => [JSON.stringify(source).slice(0, 120), source] as const))(
    "%s",
    (_label, source) => {
      const checked = rfafSourceValidator.check(source);
      if (checked.ok) {
        const valid = validateSource(source);
        expect({ calendarUrl: valid.calendarUrl, teamUrl: valid.teamUrl }).toEqual(checked.value);
      } else {
        expect(() => validateSource(source)).toThrow(ImporterError);
        try {
          validateSource(source);
        } catch (error) {
          expect((error as ImporterError).reason).toBe("misconfigured");
        }
      }
    },
  );
});
