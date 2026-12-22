// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test, vi } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import { parseCalendar } from "./parse-calendar";
import { describeRedirect, pageMarkers, safePath, safeToken, sanitizeTitle, traced, type RfafTraceEvent } from "./trace";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "latin1");

const TEAM_URL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796";

describe("RID-5 safePath keeps the path and the query parameter names only", () => {
  test("S1 the seed URL keeps its names, sorted, and none of its values", () => {
    const path = safePath(new URL(TEAM_URL));
    expect(path).toBe("/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo&cod_primaria");
    expect(path).not.toContain("45111796");
    expect(path).not.toContain("1000119");
    expect(path).not.toContain("=");
  });

  test("a URL without a query is just the pathname, and repeated names appear once", () => {
    expect(safePath(new URL("https://www.rfaf.es/pnfg/x"))).toBe("/pnfg/x");
    expect(safePath(new URL("https://www.rfaf.es/p?b=1&a=2&b=3"))).toBe("/p?a&b");
  });

  test("S2 a nested value inside a parameter never surfaces", () => {
    const path = safePath(new URL("https://www.rfaf.es/login?returnUrl=%2Fprivate%3Ftoken%3DX"));
    expect(path).toBe("/login?returnUrl");
    expect(path).not.toMatch(/token|private|X$/);
  });

  test("S4 host, scheme, userinfo, port and fragment are dropped", () => {
    const path = safePath(new URL("https://user:secret@www.rfaf.es:8443/p?id=SECRET#frag"));
    expect(path).toBe("/p?id");
    for (const leak of ["user", "secret", "8443", "frag", "rfaf", "https", "SECRET"]) expect(path).not.toContain(leak);
  });

  test("S6 a long path is cut, and the whole result stays within 200 characters", () => {
    expect(safePath(new URL(`https://www.rfaf.es/${"a".repeat(500)}`))).toHaveLength(120);
    const manyNames = Array.from({ length: 60 }, (_, i) => `name_number_${i}=v`).join("&");
    const path = safePath(new URL(`https://www.rfaf.es/${"b".repeat(500)}?${manyNames}`));
    expect(path.length).toBeLessThanOrEqual(200);
    expect(path.startsWith("/bbb")).toBe(true);
    expect(path).toContain("?name_number_");
  });
});

describe("RID-5 describeRedirect", () => {
  const base = new URL("https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1");

  test("S2 a relative same-host target is resolved, then reduced to path and names", () => {
    expect(describeRedirect("/login?returnUrl=%2Fprivate%3Ftoken%3DX", base)).toEqual({ location: "/login?returnUrl" });
  });

  test("an absolute same-host target is reduced the same way", () => {
    expect(describeRedirect("https://www.rfaf.es/a/b?x=1", base)).toEqual({ location: "/a/b?x" });
  });

  test("S3 an off-host target logs the hostname only: no path, no query", () => {
    const described = describeRedirect("https://waf.example.net/challenge/deep?token=SECRET", base);
    expect(described).toEqual({ location: null, locationHost: "waf.example.net" });
    expect(JSON.stringify(described)).not.toMatch(/challenge|SECRET|token/);
  });

  test("S5 a target that cannot be parsed is `invalid` and nothing throws", () => {
    expect(describeRedirect("http://", base)).toEqual({ location: "invalid" });
    expect(describeRedirect("https://[::1", base)).toEqual({ location: "invalid" });
  });

  test("a missing Location header is null", () => {
    expect(describeRedirect(null, base)).toEqual({ location: null });
  });
});

describe("RID-1 safeToken", () => {
  test.each(["AbortError", "ECONNRESET", "UND_ERR_CONNECT_TIMEOUT", "a.b-c_d"])("accepts %s", (value) => {
    expect(safeToken(value)).toBe(value);
  });

  test.each(["with space", "mensaje: fallo", "", "x".repeat(41), "tildeñ", "a\nb"])("rejects %j", (value) => {
    expect(safeToken(value)).toBeNull();
  });

  test.each([undefined, null, 42, {}, ["AbortError"]])("a non-string (%j) is null", (value) => {
    expect(safeToken(value)).toBeNull();
  });
});

describe("RID-6 sanitizeTitle", () => {
  test("S1 collapses every kind of whitespace and trims", () => {
    expect(sanitizeTitle("  Equipo\n\t  X   -  RFAF ", [])).toBe("Equipo X - RFAF");
  });

  test("S2 cuts to 80 characters", () => {
    expect(sanitizeTitle("t".repeat(300), [])).toHaveLength(80);
  });

  test("S3 a missing or blank title is null", () => {
    expect(sanitizeTitle(undefined, [])).toBeNull();
    expect(sanitizeTitle("  \n ", [])).toBeNull();
  });

  test("a known team name becomes [team], ignoring case and accents", () => {
    expect(sanitizeTitle("Calendario de C.D. Medina Lauxa B - RFAF", ["C.D. MEDINA LAUXA B"])).toBe("Calendario de [team] - RFAF");
    expect(sanitizeTitle("Equipo Atlético Cañero", ["atletico canero"])).toBe("Equipo [team]");
  });

  test("every occurrence and every listed name is redacted, and nothing else changes", () => {
    expect(sanitizeTitle("Alfa vs Beta vs alfa", ["Alfa", "Beta"])).toBe("[team] vs [team] vs [team]");
    expect(sanitizeTitle("Sin nombres aqui", ["Alfa", ""])).toBe("Sin nombres aqui");
  });

  test("the name is redacted before the cut, so no fragment of it survives the truncation", () => {
    const title = `${"x".repeat(70)} Real Club Deportivo`;
    const out = sanitizeTitle(title, ["Real Club Deportivo"]);
    expect(out).toBe(`${"x".repeat(70)} [team]`);
    expect(out).not.toContain("Real");
  });
});

describe("RID-4 pageMarkers: numbers and booleans only", () => {
  test("S1 the real team page", () => {
    const markers = pageMarkers(fixture("team.html"));
    expect(markers.teamNameSpan).toBe(true);
    expect(markers.playersTable).toBe(true);
    expect(markers.tables).toBeGreaterThan(0);
    expect(markers.passwordInputs).toBe(0);
  });

  test("S2 the real calendar page counts its matchday tables", () => {
    const html = fixture("calendar.html");
    const markers = pageMarkers(html);
    expect(markers.jornadaTables).toBe(parseCalendar(html).length);
    expect(markers.jornadaTables).toBeGreaterThan(0);
    expect(markers.teamNameSpan).toBe(false);
    expect(markers.playersTable).toBe(false);
  });

  test("a login-like page: a password input, a form, no tables", () => {
    const markers = pageMarkers(
      '<html><head><title>Acceso</title></head><body><form action="/x"><input type="password" name="p"><input type="password" name="q"></form></body></html>',
    );
    expect(markers).toEqual({
      tables: 0,
      forms: 1,
      passwordInputs: 2,
      teamNameSpan: false,
      playersTable: false,
      jornadaTables: 0,
    });
  });

  test.each(["", "<html>", "<<<>>>", "texto suelto &&& <table><tr><td>secreto</td></tr>", fixture("team.html")])(
    "S3 every value is a number or a boolean (%#)",
    (html) => {
      const values = Object.values(pageMarkers(html));
      expect(values).toHaveLength(6);
      for (const value of values) expect(["number", "boolean"]).toContain(typeof value);
    },
  );
});

describe("RID-2 traced", () => {
  const failing = () => {
    throw new ImporterError("unexpected-page", "The RFAF team page has an unexpected structure (no team name); use manual entry");
  };
  const html = "<html><head><title>  Mantenimiento\n RFAF </title></head><body><form><input type='password'></form></body></html>";

  test("an ImporterError emits one parse event with the title and the markers, and the same error is rethrown", () => {
    const events: RfafTraceEvent[] = [];
    let thrown: unknown;
    try {
      traced((e) => events.push(e), "squad", html, [], failing);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ImporterError);
    expect((thrown as ImporterError).reason).toBe("unexpected-page");
    expect(events).toEqual([
      {
        kind: "parse",
        parser: "squad",
        reason: "unexpected-page",
        title: "Mantenimiento RFAF",
        markers: { tables: 0, forms: 1, passwordInputs: 1, teamNameSpan: false, playersTable: false, jornadaTables: 0 },
      },
    ]);
  });

  test("the extra counts are added to the event and the title is redacted", () => {
    const events: RfafTraceEvent[] = [];
    expect(() =>
      traced(
        (e) => events.push(e),
        "fixtures",
        "<html><title>Calendario Alfa FC</title></html>",
        ["Alfa FC"],
        failing,
        () => ({ rounds: 3, matches: 12 }),
      ),
    ).toThrow(ImporterError);
    expect(events[0]).toMatchObject({ kind: "parse", parser: "fixtures", title: "Calendario [team]", rounds: 3, matches: 12 });
  });

  test("a success returns the value and emits nothing, and the markers are never computed", () => {
    const sink = vi.fn();
    const extra = vi.fn(() => ({ rounds: 1 }));
    expect(traced(sink, "calendar", html, [], () => 42, extra)).toBe(42);
    expect(sink).not.toHaveBeenCalled();
    expect(extra).not.toHaveBeenCalled();
  });

  test("without a sink the error still goes through", () => {
    expect(() => traced(undefined, "squad", html, [], failing)).toThrow(ImporterError);
  });

  test("RID-9 a throwing sink is swallowed and the original error is rethrown", () => {
    const original = new ImporterError("unexpected-page", "x; use manual entry");
    const sink = () => {
      throw new Error("sink exploded");
    };
    expect(() =>
      traced(sink, "squad", html, [], () => {
        throw original;
      }),
    ).toThrow(original);
  });

  test("an error that is not an ImporterError is rethrown with no event", () => {
    const sink = vi.fn();
    const boom = new TypeError("boom");
    expect(() =>
      traced(sink, "squad", html, [], () => {
        throw boom;
      }),
    ).toThrow(boom);
    expect(sink).not.toHaveBeenCalled();
  });
});
