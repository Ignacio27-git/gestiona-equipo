// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";
import type { RfafTeamImporterDeps, RfafTraceEvent } from "@/infrastructure/rfaf";

import { createRfafImporter } from "./rfaf";

// The importer is replaced by a script that emits chosen events, to reach limits the real client never reaches
// (it stops at 15 requests) and events a faulty emitter could produce.
const script = vi.hoisted(() => ({
  run: undefined as undefined | ((deps: { onTrace?: (event: unknown) => void }) => Promise<unknown>),
}));

vi.mock("@/infrastructure/rfaf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/infrastructure/rfaf")>()),
  createRfafTeamImporter: (deps: { onTrace?: (event: unknown) => void }) => ({
    importTeam: () => (script.run as NonNullable<typeof script.run>)(deps),
    requestCount: () => 3,
  }),
}));

const SOURCE = { calendarUrl: "https://example.test/c", teamUrl: "https://example.test/t" };
const EMPTY = {
  squad: { teamRef: "1", teamName: "T", players: [] },
  fixtures: [],
};

function wiring(log: (level: "info" | "error", line: string) => void) {
  const base: Pick<RfafTeamImporterDeps, "fetch" | "sleep" | "now"> = {
    fetch: async () => new Response(""),
    sleep: async () => undefined,
    now: () => 0,
  };
  return { ...base, contact: () => "club@example.test", log };
}

type HopEvent = Extract<RfafTraceEvent, { kind: "hop" }>;

const hop = (n: number, title = ""): HopEvent => ({
  kind: "hop",
  hop: n,
  path: `/p${title}`,
  status: 200,
  contentType: "text/html",
  bytes: 10,
  setCookie: false,
  location: null,
  headers: [],
  cookies: [],
});

/** A hop at the maximum fingerprint size: 30 names of 40 characters in both lists and seven 60-character values. */
const bigHop = (n: number): HopEvent => ({
  ...hop(n),
  headers: Array.from({ length: 30 }, (_, i) => `h${String(i).padStart(2, "0")}${"a".repeat(37)}`),
  cookies: Array.from({ length: 30 }, (_, i) => `c${String(i).padStart(2, "0")}${"b".repeat(37)}`),
  headerValues: {
    server: "s".repeat(60),
    via: "v".repeat(60),
    "x-powered-by": "p".repeat(60),
    "content-length": "1".repeat(60),
    "x-cache": "x".repeat(60),
    "x-served-by": "y".repeat(60),
    "cf-ray": "r".repeat(60),
  },
});

afterEach(() => {
  script.run = undefined;
  vi.unstubAllEnvs();
});

describe("bounds and safety of the rfaf-import line (RID-7 S4/S5, RID-9 S3)", () => {
  it("keeps at most 50 events and counts the rest as dropped", async () => {
    const lines: string[] = [];
    script.run = async (deps) => {
      for (let n = 0; n < 200; n += 1) deps.onTrace?.(hop(n));
      throw new ImporterError("unexpected-page", "x; use manual entry");
    };
    await expect(createRfafImporter(wiring((_l, line) => void lines.push(line))).importTeam(SOURCE)).rejects.toBeInstanceOf(ImporterError);

    expect(lines).toHaveLength(1);
    const body = JSON.parse((lines[0] as string).slice("rfaf-import ".length)) as { events: unknown[]; droppedEvents: number; requests: number };
    expect(body.events).toHaveLength(50);
    expect(body.droppedEvents).toBe(150);
    expect(body.requests).toBe(3);
  });

  it("stays within 16 KB even when the 50 kept events are large", async () => {
    const lines: string[] = [];
    script.run = async (deps) => {
      for (let n = 0; n < 50; n += 1) deps.onTrace?.(hop(n, "x".repeat(400)));
      throw new ImporterError("blocked", "x; use manual entry");
    };
    await expect(createRfafImporter(wiring((_l, line) => void lines.push(line))).importTeam(SOURCE)).rejects.toThrow();

    const line = lines[0] as string;
    expect(Buffer.byteLength(line)).toBeLessThanOrEqual(16 * 1024);
    const body = JSON.parse(line.slice("rfaf-import ".length)) as { events: unknown[]; droppedEvents: number };
    expect(body.events.length).toBeLessThan(50);
    expect(body.events.length).toBeGreaterThan(0);
    expect(body.droppedEvents).toBe(50 - body.events.length);
  });

  it("writes nothing until the import settles", async () => {
    const lines: string[] = [];
    let release: () => void = () => undefined;
    script.run = async (deps) => {
      deps.onTrace?.(hop(0));
      await new Promise<void>((resolve) => (release = resolve));
      return EMPTY;
    };
    const pending = createRfafImporter(wiring((_l, line) => void lines.push(line))).importTeam(SOURCE);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(lines).toEqual([]);
    release();
    await pending;
    expect(lines).toEqual(['rfaf-import {"v":1,"outcome":"ok","requests":3}']);
  });

  it("writes the same line in development and in production", async () => {
    const lines: string[] = [];
    script.run = async (deps) => {
      deps.onTrace?.(hop(0));
      throw new ImporterError("blocked", "x; use manual entry");
    };
    for (const mode of ["development", "production"]) {
      vi.stubEnv("NODE_ENV", mode);
      await createRfafImporter(wiring((_l, line) => void lines.push(line))).importTeam(SOURCE).catch(() => undefined);
    }
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(lines[1]);
  });

  it("an event that cannot be serialized is swallowed and the original error is still the one thrown", async () => {
    const lines: string[] = [];
    const original = new ImporterError("blocked", "x; use manual entry");
    script.run = async (deps) => {
      const circular: Record<string, unknown> = { kind: "hop" };
      circular.self = circular;
      deps.onTrace?.(circular);
      throw original;
    };
    await expect(createRfafImporter(wiring((_l, line) => void lines.push(line))).importTeam(SOURCE)).rejects.toBe(original);
    expect(lines).toEqual([]);
  });

  it("RID-3 S21 more than 50 hops at the maximum fingerprint size still make one valid line within the caps", async () => {
    const lines: string[] = [];
    script.run = async (deps) => {
      for (let n = 0; n < 60; n += 1) deps.onTrace?.(bigHop(n));
      throw new ImporterError("blocked", "x; use manual entry");
    };
    await expect(createRfafImporter(wiring((_l, line) => void lines.push(line))).importTeam(SOURCE)).rejects.toThrow();

    expect(lines).toHaveLength(1);
    const line = lines[0] as string;
    expect(line.startsWith("rfaf-import ")).toBe(true);
    expect(Buffer.byteLength(line)).toBeLessThanOrEqual(16 * 1024);
    const body = JSON.parse(line.slice("rfaf-import ".length)) as { events: unknown[]; droppedEvents: number };
    expect(body.events.length).toBeGreaterThan(0);
    expect(body.events.length).toBeLessThanOrEqual(50);
    expect(body.droppedEvents).toBe(60 - body.events.length);
  });
});
