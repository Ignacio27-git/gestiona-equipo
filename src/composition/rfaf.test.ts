// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { previewTeamImport } from "@/application/importer/team-onboarding";
import type { Viewer } from "@/application/access/viewer";
import { rfafSourceValidator, type RfafTeamImporterDeps } from "@/infrastructure/rfaf";

import { RFAF_IMPORT_DEADLINE_MS, RFAF_REQUEST_TIMEOUT_MS, createRfafImporter } from "./rfaf";

type FetchLike = RfafTeamImporterDeps["fetch"];

const FIXTURES = join(__dirname, "..", "infrastructure", "rfaf", "__fixtures__");
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)));

const CALENDAR_URL =
  "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9";
const TEAM_URL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796";
const ADMIN: Viewer = { userId: "u1", isClubAdmin: true };

/** Answers each page with a same-host redirect first (as the real site does), then the fixture. */
function rfafStub() {
  const urls: string[] = [];
  const headers: Record<string, string>[] = [];
  const fetchStub = vi.fn<FetchLike>(async (url, init) => {
    urls.push(url);
    headers.push(init.headers as Record<string, string>);
    const parsed = new URL(url);
    const seen = urls.filter((u) => u === url).length;
    if (seen === 1) {
      return new Response(null, { status: 302, headers: { Location: url, "Set-Cookie": "sid=1; Path=/" } });
    }
    const name = parsed.pathname.endsWith("NFG_VisEquipos") ? "team.html" : "calendar.html";
    return new Response(fixture(name));
  });
  return { fetchStub, urls, headers };
}

function wiring(fetchStub: FetchLike, extra: Partial<Parameters<typeof createRfafImporter>[0]> = {}) {
  return { fetch: fetchStub, sleep: async () => undefined, now: () => 0, contact: () => "club@example.test", ...extra };
}

afterEach(() => vi.unstubAllEnvs());

describe("RFAF composition wiring", () => {
  it("previews the squad and fixtures with exactly one import over the two pages (S-RTO-7)", async () => {
    const { fetchStub, urls, headers } = rfafStub();
    const importer = createRfafImporter(wiring(fetchStub));
    const spy = vi.spyOn(importer, "importTeam");

    const result = await previewTeamImport(
      { validator: rfafSourceValidator, importer },
      ADMIN,
      { calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.teamName.length).toBeGreaterThan(0);
    expect(result.value.players.length).toBeGreaterThan(0);
    expect(result.value.fixtures.length).toBeGreaterThan(0);
    expect(spy).toHaveBeenCalledTimes(1);
    // 4 HTTP requests = 2 pages, each followed by one same-host redirect; nothing else is requested.
    expect(urls).toEqual([TEAM_URL, TEAM_URL, CALENDAR_URL, CALENDAR_URL]);
    expect(headers.every((h) => h["User-Agent"] === "gestiona-equipo/0.1 (club@example.test) automated-client")).toBe(true);
  });

  it("sends no request and reports misconfigured when RFAF_CONTACT is blank (S-RTO-18 path)", async () => {
    for (const blank of [undefined, "", "   "]) {
      const { fetchStub } = rfafStub();
      const importer = createRfafImporter(wiring(fetchStub, { contact: () => blank }));

      const result = await previewTeamImport(
        { validator: rfafSourceValidator, importer },
        ADMIN,
        { calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL },
      );

      expect(result).toEqual({ ok: false, error: { kind: "import", reason: "misconfigured" } });
      expect(fetchStub).not.toHaveBeenCalled();
    }
  });

  it("reads RFAF_CONTACT from the environment at call time, not at import time", async () => {
    const { fetchStub, headers } = rfafStub();
    const importer = createRfafImporter({ fetch: fetchStub, sleep: async () => undefined, now: () => 0 });

    vi.stubEnv("RFAF_CONTACT", "");
    const blank = await previewTeamImport({ validator: rfafSourceValidator, importer }, ADMIN, {
      calendarUrl: CALENDAR_URL,
      teamUrl: TEAM_URL,
    });
    expect(blank).toEqual({ ok: false, error: { kind: "import", reason: "misconfigured" } });
    expect(fetchStub).not.toHaveBeenCalled();

    vi.stubEnv("RFAF_CONTACT", "board@club.test");
    const filled = await previewTeamImport({ validator: rfafSourceValidator, importer }, ADMIN, {
      calendarUrl: CALENDAR_URL,
      teamUrl: TEAM_URL,
    });
    expect(filled.ok).toBe(true);
    expect(headers[0]?.["User-Agent"]).toContain("(board@club.test)");
  });

  it("ends in the unavailable path when a request outlives the timeout (S-RTO-17)", async () => {
    const hanging = vi.fn<FetchLike>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const importer = createRfafImporter(wiring(hanging, { requestTimeoutMs: 20 }));

    const result = await previewTeamImport({ validator: rfafSourceValidator, importer }, ADMIN, {
      calendarUrl: CALENDAR_URL,
      teamUrl: TEAM_URL,
    });

    expect(result).toEqual({ ok: false, error: { kind: "import", reason: "unavailable" } });
    expect(hanging).toHaveBeenCalledTimes(1);
  });

  it("also aborts when the whole-import deadline is shorter than the request timeout", async () => {
    const hanging = vi.fn<FetchLike>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const importer = createRfafImporter(wiring(hanging, { requestTimeoutMs: 60_000, importDeadlineMs: 20 }));

    const result = await previewTeamImport({ validator: rfafSourceValidator, importer }, ADMIN, {
      calendarUrl: CALENDAR_URL,
      teamUrl: TEAM_URL,
    });

    expect(result).toEqual({ ok: false, error: { kind: "import", reason: "unavailable" } });
  });

  it("gives every request a signal and uses the designed limits (10 s per request, 45 s per import)", async () => {
    const { fetchStub } = rfafStub();
    const signals: (AbortSignal | null | undefined)[] = [];
    const spying: FetchLike = (url, init) => {
      signals.push(init.signal);
      return fetchStub(url, init);
    };
    const importer = createRfafImporter(wiring(spying));

    await importer.importTeam({ calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL });

    expect(signals).toHaveLength(4);
    expect(signals.every((s) => s instanceof AbortSignal && !s.aborted)).toBe(true);
    expect(RFAF_REQUEST_TIMEOUT_MS).toBe(10_000);
    expect(RFAF_IMPORT_DEADLINE_MS).toBe(45_000);
  });

  it("has no environment switch that could select fixtures (S-RTO-22)", () => {
    const source = readFileSync(join(__dirname, "rfaf.ts"), "utf8");
    expect(source).not.toMatch(/createFixtureFetch|__fixtures__|FIXTURE/i);
    const envReads = [...source.matchAll(/process\.env\.(\w+)/g)].map((m) => m[1]);
    expect(envReads).toEqual(["RFAF_CONTACT"]);
    expect(source).not.toMatch(/NEXT_PUBLIC_/);
  });
});
