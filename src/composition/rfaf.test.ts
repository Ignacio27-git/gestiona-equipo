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
  return { fetch: fetchStub, sleep: async () => undefined, now: () => 0, contact: () => "club@example.test", log: () => undefined, ...extra };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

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

const OTHER_TEAM_URL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=99";
const SOURCE = { calendarUrl: CALENDAR_URL, teamUrl: TEAM_URL };
const SENTINEL = "sentinel-contact@leak.test";

type LogCall = readonly ["info" | "error", string];

function recorder() {
  const calls: LogCall[] = [];
  return { calls, log: (level: "info" | "error", line: string) => void calls.push([level, line]) };
}

const bodyOf = (line: string) => JSON.parse(line.slice("rfaf-import ".length)) as Record<string, unknown>;

function preview(importer: ReturnType<typeof createRfafImporter>) {
  return previewTeamImport({ validator: rfafSourceValidator, importer }, ADMIN, SOURCE);
}

describe("one rfaf-import log line per import (D-53, RID-7 to RID-10)", () => {
  /** Team page: redirect to a login-like page that carries names, a cookie and a query value. */
  function loginStub() {
    return vi.fn<FetchLike>(async (url) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith("NFG_VisEquipos") && !parsed.search.includes("again")) {
        return new Response(null, {
          status: 302,
          headers: { Location: "/login?returnUrl=%2Fprivate%3Ftoken%3DSECRETVALUE", "Set-Cookie": "sid=SECRETCOOKIE; Path=/" },
        });
      }
      return new Response(
        '<html><head><title>Acceso - Player 01 </title></head><body><form><input type="password"></form></body></html>',
      );
    });
  }

  it("S1 a failed preview logs exactly one error line with the hops and the failing parser, and nothing else", async () => {
    const { calls, log } = recorder();
    const importer = createRfafImporter(wiring(loginStub(), { log, contact: () => SENTINEL }));

    const result = await preview(importer);

    expect(result).toEqual({ ok: false, error: { kind: "import", reason: "unexpected-page" } });
    expect(calls).toHaveLength(1);
    const [level, line] = calls[0] as LogCall;
    expect(level).toBe("error");
    expect(line.startsWith("rfaf-import {")).toBe(true);
    expect(line).not.toContain("\n");
    expect(bodyOf(line)).toEqual({
      v: 1,
      outcome: "failed",
      reason: "unexpected-page",
      requests: 2,
      elapsedMs: 0,
      events: [
        { kind: "hop", hop: 0, path: "/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo&cod_primaria", status: 302, contentType: null, bytes: null, setCookie: true, location: "/login?returnUrl", headers: ["location", "set-cookie"], cookies: ["sid"] },
        { kind: "hop", hop: 1, path: "/login?returnUrl", status: 200, contentType: "text/plain", bytes: expect.any(Number), setCookie: false, location: null, headers: ["content-type"], cookies: [] },
        {
          kind: "parse",
          parser: "squad",
          reason: "unexpected-page",
          title: "Acceso - Player 01",
          markers: { tables: 0, forms: 1, passwordInputs: 1, teamNameSpan: false, playersTable: false, jornadaTables: 0 },
        },
      ],
    });
  });

  it("RID-3 no name, query value, cookie, User-Agent or contact reaches the line, on a failure with real names", async () => {
    const { calls, log } = recorder();
    const stub = vi.fn<FetchLike>(async (url) =>
      new URL(url).pathname.endsWith("NFG_VisEquipos")
        ? new Response(fixture("team.html"), { headers: { "Set-Cookie": "sid=SECRETCOOKIE" } })
        : new Response('<html><head><title>Calendario C.D. MEDINA LAUXA "B"</title></head><body></body></html>'),
    );
    const importer = createRfafImporter(wiring(stub, { log, contact: () => SENTINEL }));

    expect((await preview(importer)).ok).toBe(false);

    expect(calls).toHaveLength(1);
    const line = (calls[0] as LogCall)[1];
    expect(bodyOf(line).events).toEqual(expect.arrayContaining([expect.objectContaining({ parser: "calendar", title: "Calendario [team]" })]));
    // D-55: the cookie NAME is allowed, but only inside `cookies`; its value and the contact never appear.
    const hops = (bodyOf(line).events as Array<Record<string, unknown>>).filter((event) => event.kind === "hop");
    expect(hops[0]).toMatchObject({ cookies: ["sid"] });
    expect(JSON.stringify(hops.map((hop) => ({ ...hop, cookies: [] })))).not.toContain("sid");
    for (const leak of ["Player 01", "MEDINA", "45111796", "1000119", "1000120", "48466362", "SECRETCOOKIE", "SENTINEL", SENTINEL, "automated-client", "gestiona-equipo"]) {
      expect(line.toLowerCase()).not.toContain(leak.toLowerCase());
    }
  });

  it("RID-7 S2 a redirect followed by a 403 lists both hops and the blocked reason", async () => {
    const { calls, log } = recorder();
    let n = 0;
    const stub = vi.fn<FetchLike>(async () =>
      ++n === 1 ? new Response(null, { status: 302, headers: { Location: TEAM_URL } }) : new Response("no", { status: 403 }),
    );
    const result = await preview(createRfafImporter(wiring(stub, { log })));

    expect(result).toEqual({ ok: false, error: { kind: "import", reason: "blocked" } });
    const body = bodyOf((calls[0] as LogCall)[1]);
    expect(body).toMatchObject({ outcome: "failed", reason: "blocked", requests: 2 });
    expect((body.events as Array<{ status: number }>).map((e) => e.status)).toEqual([302, 403]);
  });

  it("RID-7 S3 a failure with no response logs the transport event", async () => {
    const { calls, log } = recorder();
    const stub = vi.fn<FetchLike>(async () => {
      throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
    });
    await preview(createRfafImporter(wiring(stub, { log })));

    expect(bodyOf((calls[0] as LogCall)[1])).toMatchObject({
      reason: "unavailable",
      requests: 1,
      events: [{ kind: "transport", hop: 0, error: "TypeError", code: "ENOTFOUND" }],
    });
  });

  it("RID-7 S6 an error that is not an ImporterError logs error:<name> without its message and still propagates", async () => {
    const { calls, log } = recorder();
    const { fetchStub } = rfafStub();
    const boom = new RangeError("secret message from the clock");
    const importer = createRfafImporter(
      wiring(fetchStub, {
        log,
        sleep: async () => {
          throw boom;
        },
      }),
    );

    await expect(importer.importTeam(SOURCE)).rejects.toBe(boom);

    expect(calls).toHaveLength(1);
    expect(bodyOf((calls[0] as LogCall)[1])).toMatchObject({ outcome: "failed", reason: "error:RangeError", requests: 1 });
    expect((calls[0] as LogCall)[1]).not.toContain("secret");
  });

  it("D-54 a failure after an empty 200 and its empty repeat counts both requests and flags only the second hop", async () => {
    const { calls, log } = recorder();
    const stub = vi.fn<FetchLike>(
      async () => new Response(new Uint8Array(0), { status: 200, headers: { "Set-Cookie": "sid=SECRETCOOKIE; Path=/" } }),
    );

    const result = await preview(createRfafImporter(wiring(stub, { log })));

    expect(result).toEqual({ ok: false, error: { kind: "import", reason: "unexpected-page" } });
    expect(stub).toHaveBeenCalledTimes(2);
    const body = bodyOf((calls[0] as LogCall)[1]);
    expect(body).toMatchObject({ outcome: "failed", reason: "unexpected-page", requests: 2 });
    const hops = (body.events as Array<Record<string, unknown>>).filter((event) => event.kind === "hop");
    expect(hops).toEqual([
      expect.objectContaining({ hop: 0, status: 200, bytes: 0, setCookie: true }),
      expect.objectContaining({ hop: 1, status: 200, bytes: 0, setCookie: true, repeat: true }),
    ]);
    expect(hops[0]).not.toHaveProperty("repeat");
    expect(hops).toEqual([expect.objectContaining({ cookies: ["sid"] }), expect.objectContaining({ cookies: ["sid"] })]);
    expect((calls[0] as LogCall)[1]).not.toMatch(/SECRETCOOKIE/i);
  });

  it("RID-8 S3 a success that needed repeats counts them and keeps exactly the keys v, outcome and requests", async () => {
    const { calls, log } = recorder();
    const seen = new Map<string, number>();
    const stub = vi.fn<FetchLike>(async (url) => {
      const times = (seen.get(url) ?? 0) + 1;
      seen.set(url, times);
      if (times === 1) return new Response(new Uint8Array(0), { status: 200, headers: { "Set-Cookie": "sid=1; Path=/" } });
      return new Response(fixture(new URL(url).pathname.endsWith("NFG_VisEquipos") ? "team.html" : "calendar.html"));
    });

    expect((await preview(createRfafImporter(wiring(stub, { log })))).ok).toBe(true);

    expect(calls).toHaveLength(1);
    const [level, line] = calls[0] as LogCall;
    expect(level).toBe("info");
    expect(bodyOf(line)).toEqual({ v: 1, outcome: "ok", requests: 4 });
    expect(Object.keys(bodyOf(line))).toEqual(["v", "outcome", "requests"]);
    expect(line).not.toContain("repeat");
  });

  it("RID-8 a successful import logs one info line with only the version, the outcome and the request count", async () => {
    const { calls, log } = recorder();
    const { fetchStub } = rfafStub();

    expect((await preview(createRfafImporter(wiring(fetchStub, { log })))).ok).toBe(true);

    expect(calls).toEqual([["info", 'rfaf-import {"v":1,"outcome":"ok","requests":4}']]);
  });

  it("RID-10 S1 concurrent imports each log only their own events", async () => {
    const { calls, log } = recorder();
    const { fetchStub } = rfafStub();
    const routed = vi.fn<FetchLike>(async (url, init) =>
      url.includes("Codigo_Equipo=99") ? new Response("no", { status: 403 }) : fetchStub(url, init),
    );
    const importer = createRfafImporter(wiring(routed, { log }));

    const [good, bad] = await Promise.allSettled([
      importer.importTeam(SOURCE),
      importer.importTeam({ calendarUrl: CALENDAR_URL, teamUrl: OTHER_TEAM_URL }),
    ]);

    expect(good.status).toBe("fulfilled");
    expect(bad.status).toBe("rejected");
    const byLevel = Object.fromEntries(calls.map(([level, line]) => [level, bodyOf(line)]));
    expect(byLevel.info).toEqual({ v: 1, outcome: "ok", requests: 4 });
    expect(byLevel.error).toMatchObject({ reason: "blocked", requests: 1, events: [{ kind: "hop", hop: 0, status: 403 }] });
  });

  it("RID-10 S2/S3 consecutive failures restart at hop 0, and two factories never share a buffer", async () => {
    const first = recorder();
    const second = recorder();
    const refuse = vi.fn<FetchLike>(async () => new Response("no", { status: 403 }));
    const one = createRfafImporter(wiring(refuse, { log: first.log }));
    const two = createRfafImporter(wiring(refuse, { log: second.log }));

    await preview(one);
    await preview(one);
    await preview(two);

    expect(first.calls).toHaveLength(2);
    expect(second.calls).toHaveLength(1);
    for (const [, line] of [...first.calls, ...second.calls]) {
      expect(bodyOf(line).events).toEqual([expect.objectContaining({ hop: 0, status: 403 })]);
    }
  });

  it("RID-9 S2 a log sink that throws changes neither the failure nor the success", async () => {
    const throwing = () => {
      throw new Error("sink exploded");
    };
    const refuse = vi.fn<FetchLike>(async () => new Response("no", { status: 403 }));
    expect(await preview(createRfafImporter(wiring(refuse, { log: throwing })))).toEqual({
      ok: false,
      error: { kind: "import", reason: "blocked" },
    });
    const { fetchStub } = rfafStub();
    expect((await preview(createRfafImporter(wiring(fetchStub, { log: throwing })))).ok).toBe(true);
  });

  it("RID-11 S4 without a sink nothing is written and imports behave as before", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { fetchStub } = rfafStub();
    expect((await preview(createRfafImporter(wiring(fetchStub, { log: undefined })))).ok).toBe(true);
    const refuse = vi.fn<FetchLike>(async () => new Response("no", { status: 403 }));
    expect((await preview(createRfafImporter(wiring(refuse, { log: undefined })))).ok).toBe(false);
    expect(info).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("the default sink writes failures with console.error and successes with console.info", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { fetchStub } = rfafStub();
    const withoutLog = { fetch: fetchStub, sleep: async () => undefined, now: () => 0, contact: () => "club@example.test" };

    await preview(createRfafImporter(withoutLog));
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith('rfaf-import {"v":1,"outcome":"ok","requests":4}');
    expect(error).not.toHaveBeenCalled();

    const refuse = vi.fn<FetchLike>(async () => new Response("no", { status: 403 }));
    await preview(createRfafImporter({ ...withoutLog, fetch: refuse }));
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0]).startsWith("rfaf-import {")).toBe(true);
    expect(info).toHaveBeenCalledTimes(1);
  });
});
