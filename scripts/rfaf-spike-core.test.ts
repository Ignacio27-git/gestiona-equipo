// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { DEFAULT_SOURCE, parseArgs, run, type SpikeIo } from "./rfaf-spike-core";

function makeIo(overrides: Partial<SpikeIo> = {}) {
  const logs: string[] = [];
  const writes = new Map<string, string | Uint8Array>();
  const throwingFetch = vi.fn(async () => {
    throw new Error("network must not be used");
  });
  const executed: Array<Parameters<SpikeIo["execute"]>> = [];
  const io: SpikeIo = {
    fetch: throwingFetch,
    fixtureFetch: vi.fn(async () => new Response("fixture")),
    sleep: async () => {},
    now: () => Date.UTC(2026, 11, 9, 15, 30, 5),
    log: (line) => logs.push(line),
    loadEnvFile: () => {},
    fs: {
      mkdir: async () => {},
      writeFile: async (path, data) => {
        writes.set(path, data);
      },
      readdir: async () => [],
      readFile: async () => new Uint8Array(),
    },
    anonymize: vi.fn(async () => ["anonymized 2 pages"]),
    captureSeeds: vi.fn(async (_deps, onPage) => {
      onPage("calendar", { path: "/cal?x=1", status: 200, contentType: "text/html", bytes: Uint8Array.from([0xd1]) });
      onPage("team", { path: "/team?y=2", status: 200, contentType: null, bytes: Uint8Array.from([0x41]) });
      return { requestCount: 2 };
    }),
    execute: vi.fn(async (...args: Parameters<SpikeIo["execute"]>) => {
      executed.push(args);
      return { lines: ["squad printed"], requestCount: 3 };
    }),
    ...overrides,
  };
  return { io, logs, writes, throwingFetch, executed };
}

describe("parseArgs (D-28: two pasted URLs, no navigation)", () => {
  test("defaults to the user-provided calendar and team URLs", () => {
    expect(DEFAULT_SOURCE.calendarUrl).toMatch(/^https:\/\/www\.rfaf\.es\/pnfg\/NPcd\/NFG_VisCalendario_Vis\?/);
    expect(DEFAULT_SOURCE.teamUrl).toMatch(/^https:\/\/www\.rfaf\.es\/pnfg\/NPcd\/NFG_VisEquipos\?/);
    expect(parseArgs([])).toEqual({
      live: false,
      saveFixtures: false,
      anonymizeDir: null,
      source: DEFAULT_SOURCE,
    });
  });

  test("CLI arguments override the URLs and set the flags", () => {
    const options = parseArgs([
      "--live",
      "--save-fixtures",
      "--team-url",
      "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=7",
      "--calendar-url=https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?codgrupo=1",
      "--anonymize",
      ".rfaf-captures/x",
    ]);
    expect(options).toEqual({
      live: true,
      saveFixtures: true,
      anonymizeDir: ".rfaf-captures/x",
      source: {
        calendarUrl: "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?codgrupo=1",
        teamUrl: "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=7",
      },
    });
  });

  test("rejects unknown flags, the removed navigation flags and missing values", () => {
    expect(() => parseArgs(["--nope"])).toThrow(/Unknown argument/);
    expect(() => parseArgs(["--team-url"])).toThrow(/needs a value/);
    for (const removed of ["--delegation", "--competition", "--group", "--team"]) {
      expect(() => parseArgs([removed, "x"])).toThrow(/Unknown argument/);
    }
  });
});

describe("run (RP-9)", () => {
  test("S1 without --live the real fetch is never used and offline fixtures are wired", async () => {
    const { io, throwingFetch, executed, logs } = makeIo();
    expect(await run([], {}, io)).toBe(0);
    expect(throwingFetch).not.toHaveBeenCalled();
    expect(executed).toHaveLength(1);
    const [options, deps] = executed[0] as Parameters<SpikeIo["execute"]>;
    expect(options.live).toBe(false);
    expect(deps.fetch).toBe(io.fixtureFetch);
    expect(deps.contact).toBe("offline-fixtures");
    expect(deps.onResponse).toBeUndefined();
    expect(options.source).toEqual(DEFAULT_SOURCE);
    expect(logs).toContain("squad printed");
    expect(logs).toContain("requests 3/15");
  });

  test("offline mode never really sleeps; --live keeps the injected sleep (3 s spacing)", async () => {
    const sleeps: number[] = [];
    const { io, executed } = makeIo({ sleep: async (ms) => void sleeps.push(ms) });
    await run([], {}, io);
    await (executed[0] as Parameters<SpikeIo["execute"]>)[1].sleep(3000);
    expect(sleeps).toEqual([]);
    await run(["--live"], { RFAF_CONTACT: "club@example.test" }, io);
    expect((executed[1] as Parameters<SpikeIo["execute"]>)[1].sleep).toBe(io.sleep);
  });

  test.each([undefined, "", "  "])("S2 --live with RFAF_CONTACT=%j exits non-zero before any request", async (contact) => {
    const { io, throwingFetch, executed, logs } = makeIo();
    expect(await run(["--live"], { RFAF_CONTACT: contact }, io)).not.toBe(0);
    expect(throwingFetch).not.toHaveBeenCalled();
    expect(executed).toHaveLength(0);
    expect(logs.join("\n")).toMatch(/RFAF_CONTACT/);
  });

  test("--live loads .env.local before reading the contact and uses the real fetch", async () => {
    const env: Record<string, string | undefined> = {};
    const { io, executed } = makeIo({
      loadEnvFile: () => {
        env.RFAF_CONTACT = "club@example.test";
      },
    });
    expect(await run(["--live"], env, io)).toBe(0);
    const [, deps] = executed[0] as Parameters<SpikeIo["execute"]>;
    expect(deps.fetch).toBe(io.fetch);
    expect(deps.contact).toBe("club@example.test");
  });

  test("S3 --save-fixtures without --live writes nothing and explains", async () => {
    const { io, writes, logs, executed } = makeIo();
    expect(await run(["--save-fixtures"], {}, io)).toBe(0);
    expect(writes.size).toBe(0);
    expect(executed[0]?.[1].onResponse).toBeUndefined();
    expect(logs.join("\n")).toMatch(/--save-fixtures only works together with --live/);
  });

  test("S4a seeded capture: --live --save-fixtures writes named raw pages and a manifest under .rfaf-captures only", async () => {
    const { io, writes, executed, logs } = makeIo();
    expect(await run(["--live", "--save-fixtures"], { RFAF_CONTACT: "club@example.test" }, io)).toBe(0);
    expect(executed).toHaveLength(0);
    const paths = [...writes.keys()];
    expect(paths).toEqual([
      ".rfaf-captures/20261209T153005Z/calendar.html",
      ".rfaf-captures/20261209T153005Z/team.html",
      ".rfaf-captures/20261209T153005Z/manifest.json",
    ]);
    expect(writes.get(paths[0] as string)).toEqual(Uint8Array.from([0xd1]));
    const manifest = JSON.parse(writes.get(paths[2] as string) as string) as unknown;
    expect(manifest).toEqual([
      { file: "calendar.html", path: "/cal?x=1", status: 200, contentType: "text/html" },
      { file: "team.html", path: "/team?y=2", status: 200, contentType: null },
    ]);
    expect(JSON.stringify(manifest)).not.toMatch(/cookie|user-agent|club@example/i);
    expect(logs).toContain("requests 2/15");
  });

  test("S4b seeded capture passes the real fetch and the contact to the capture", async () => {
    const { io } = makeIo();
    await run(["--live", "--save-fixtures"], { RFAF_CONTACT: "club@example.test" }, io);
    const [deps] = (io.captureSeeds as ReturnType<typeof vi.fn>).mock.calls[0] as Parameters<SpikeIo["captureSeeds"]>;
    expect(deps.fetch).toBe(io.fetch);
    expect(deps.contact).toBe("club@example.test");
  });

  test("S4c seeded capture without a contact exits non-zero and never captures", async () => {
    const { io, writes } = makeIo();
    expect(await run(["--live", "--save-fixtures"], {}, io)).toBe(1);
    expect(io.captureSeeds).not.toHaveBeenCalled();
    expect(writes.size).toBe(0);
  });

  test("S4d a blocked seeded capture reports the error, exits non-zero and still keeps what was saved", async () => {
    const { io, writes, logs } = makeIo({
      captureSeeds: vi.fn(async (_deps, onPage) => {
        onPage("calendar", { path: "/cal", status: 200, contentType: null, bytes: Uint8Array.from([0x41]) });
        throw new Error("RFAF refused the request (HTTP 403); use manual entry");
      }),
    });
    expect(await run(["--live", "--save-fixtures"], { RFAF_CONTACT: "club@example.test" }, io)).toBe(1);
    expect(logs.join("\n")).toContain("HTTP 403");
    expect([...writes.keys()]).toContain(".rfaf-captures/20261209T153005Z/calendar.html");
  });

  test("--live alone (no --save-fixtures) keeps using the importer, not the seed capture", async () => {
    const { io, executed } = makeIo();
    await run(["--live"], { RFAF_CONTACT: "club@example.test" }, io);
    expect(executed).toHaveLength(1);
    expect(io.captureSeeds).not.toHaveBeenCalled();
  });

  test("an importer failure exits non-zero and prints the message", async () => {
    const { io, logs } = makeIo({
      execute: vi.fn(async () => {
        throw new Error("RFAF refused; use manual entry");
      }),
    });
    expect(await run([], {}, io)).toBe(1);
    expect(logs.join("\n")).toContain("RFAF refused; use manual entry");
  });

  test("a bad argument exits with 2 without executing", async () => {
    const { io, executed } = makeIo();
    expect(await run(["--bogus"], {}, io)).toBe(2);
    expect(executed).toHaveLength(0);
  });

  test("--anonymize runs offline: no import, no fetch, even next to --live", async () => {
    const { io, throwingFetch, executed, logs } = makeIo();
    expect(await run(["--anonymize", ".rfaf-captures/x", "--live"], {}, io)).toBe(0);
    expect(io.anonymize).toHaveBeenCalledWith(".rfaf-captures/x");
    expect(executed).toHaveLength(0);
    expect(throwingFetch).not.toHaveBeenCalled();
    expect(logs).toContain("anonymized 2 pages");
  });

  test("--anonymize reports a failure with a non-zero exit", async () => {
    const { io, logs } = makeIo({
      anonymize: vi.fn(async () => {
        throw new Error("no person selectors configured");
      }),
    });
    expect(await run(["--anonymize", "dir"], {}, io)).toBe(1);
    expect(logs.join("\n")).toContain("no person selectors configured");
  });
});
