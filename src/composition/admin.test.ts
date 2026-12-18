// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createAdminAuthClient, createSessionClient } = vi.hoisted(() => ({
  createAdminAuthClient: vi.fn(),
  createSessionClient: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@/infrastructure/supabase/env", () => ({
  readSupabaseEnv: () => ({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" }),
}));
vi.mock("@/infrastructure/supabase/server-client", () => ({ createSessionClient }));
vi.mock("@/infrastructure/supabase/admin", () => ({ createAdminAuthClient }));
// The real importer spaces its requests with a sleep; the wiring under test is everything else.
vi.mock("@/composition/rfaf", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/composition/rfaf")>();
  return { ...original, createRfafImporter: (overrides = {}) => original.createRfafImporter({ sleep: async () => undefined, ...overrides }) };
});

import {
  createCoachAccount,
  createRfafTeam,
  deactivateCoachAccount,
  importRfafTeam,
  listCoachAccounts,
  listAllTeams,
  previewRfafTeam,
  refreshRfafTeam,
  rfafSourceStatus,
} from "@/composition/admin";
import { FORMAT_PRESETS } from "@/domain/team";

const ADMIN_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

/** A session client for one request: who is signed in, and whether they are an admin. */
function sessionAs(user: { id: string } | null, isAdmin: boolean) {
  const rows = (data: unknown) => Object.assign(Promise.resolve({ data, error: null }), { eq: async () => ({ data, error: null }) });
  return {
    auth: { getUser: async () => ({ data: { user }, error: user ? null : { status: 401 } }) },
    rpc: async (fn: string) => ({ data: fn === "is_club_admin" ? isAdmin : [], error: null }),
    from: (table: string) => ({
      select: () => rows(table === "teams" ? [] : [{ user_id: ADMIN_ID, display_name: "Admin" }]),
    }),
  };
}

const adminAuth = () => ({
  auth: {
    admin: {
      listUsers: vi.fn(async () => ({ data: { users: [{ id: ADMIN_ID, email: "admin@club.test" }] }, error: null })),
      createUser: vi.fn(),
      getUserById: vi.fn(),
      updateUserById: vi.fn(),
    },
  },
});

describe("composition admin wiring", () => {
  beforeEach(() => {
    createAdminAuthClient.mockReset();
    createSessionClient.mockReset();
  });

  it("never builds the secret-key client for a coach (S-CA-1)", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: "coach" }, false));

    expect(await createCoachAccount({ email: "a@club.test", displayName: "A", password: "0123456789" })).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(await listCoachAccounts()).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await deactivateCoachAccount({ userId: ADMIN_ID })).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(createAdminAuthClient).not.toHaveBeenCalled();
  });

  it("never builds the secret-key client without a session (S-CA-2)", async () => {
    createSessionClient.mockReturnValue(sessionAs(null, false));

    expect(await listCoachAccounts()).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(createAdminAuthClient).not.toHaveBeenCalled();
  });

  it("builds it once, only when an admin's request reaches the accounts adapter", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: ADMIN_ID }, true));
    const admin = adminAuth();
    createAdminAuthClient.mockReturnValue(admin);

    const result = await listCoachAccounts();

    expect(result.ok && result.value).toEqual([
      { userId: ADMIN_ID, email: "admin@club.test", displayName: "Admin", active: true, isAdmin: false },
    ]);
    expect(createAdminAuthClient).toHaveBeenCalledTimes(1);
  });

  it("lists teams for an admin without touching the secret key at all", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: ADMIN_ID }, true));

    expect(await listAllTeams()).toEqual({ ok: true, value: [] });
    expect(createAdminAuthClient).not.toHaveBeenCalled();
  });
});

describe("composition RFAF onboarding wiring", () => {
  const LINKS = {
    calendarUrl:
      "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9",
    teamUrl: "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796",
  };

  beforeEach(() => {
    createAdminAuthClient.mockReset();
    createSessionClient.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("refuses a coach before any network or write (S-RTO-1)", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: "coach" }, false));
    const network = vi.fn();
    vi.stubGlobal("fetch", network);

    expect(await previewRfafTeam(LINKS)).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await createRfafTeam({ name: "A", preset: "F7", kitName: "Local", ...LINKS })).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(network).not.toHaveBeenCalled();
  });

  it("rejects an off-host link for an admin with zero requests (S-RTO-3)", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: ADMIN_ID }, true));
    const network = vi.fn();
    vi.stubGlobal("fetch", network);

    const result = await previewRfafTeam({ ...LINKS, teamUrl: "https://evil.example/pnfg/NPcd/NFG_VisEquipos" });

    expect(result).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "teamUrl", code: "invalid" }] },
    });
    expect(network).not.toHaveBeenCalled();
  });

  it("builds the importer only when the admin's links pass: blank contact reports misconfigured with no request", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: ADMIN_ID }, true));
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    vi.stubEnv("RFAF_CONTACT", "");

    expect(await previewRfafTeam(LINKS)).toEqual({ ok: false, error: { kind: "import", reason: "misconfigured" } });
    expect(network).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("confirm creates through the catalog with the validated links and never touches the network (S-RTO-11)", async () => {
    const rpc = vi.fn(async (fn: string) => ({
      data: fn === "is_club_admin" ? true : { id: "t1", name: "Benjamin", format: "F7", created_at: "2026-12-17T00:00:00Z" },
      error: null,
    }));
    createSessionClient.mockReturnValue({ ...sessionAs({ id: ADMIN_ID }, true), rpc });
    const network = vi.fn();
    vi.stubGlobal("fetch", network);

    await createRfafTeam({ name: "Benjamin", preset: "F7", kitName: "Local", ...LINKS });

    expect(network).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith(
      "create_team_with_source",
      expect.objectContaining({ p_name: "Benjamin", p_kit_name: "Local", p_calendar_url: LINKS.calendarUrl, p_team_url: LINKS.teamUrl }),
    );
  });
});

describe("composition RFAF import wiring", () => {
  const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
  const STORED = {
    calendar_url:
      "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9",
    team_url: "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796",
  };

  /** A session client for an import request: the team, and its stored links when `source` is not null. */
  function importSession(user: { id: string } | null, isAdmin: boolean, source: typeof STORED | null) {
    const rpc = vi.fn(async (fn: string) => ({ data: fn === "is_club_admin" ? isAdmin : null, error: null }));
    const rowFor = (table: string) =>
      table === "teams" ? { id: TEAM_ID, name: "Benjamin A", format: FORMAT_PRESETS.F7 } : source;
    const client = {
      auth: { getUser: async () => ({ data: { user }, error: user ? null : { status: 401 } }) },
      rpc,
      from: (table: string) => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rowFor(table), error: null }) }) }),
        insert: vi.fn(async () => ({ error: null })),
      }),
    };
    return { client, rpc };
  }

  beforeEach(() => {
    createAdminAuthClient.mockReset();
    createSessionClient.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("refuses a coach and a missing session before any network or write (RI-1)", async () => {
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    const coach = importSession({ id: "coach" }, false, STORED);
    createSessionClient.mockReturnValue(coach.client);

    expect(await importRfafTeam({ teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await rfafSourceStatus(TEAM_ID)).toEqual({ ok: false, error: { kind: "forbidden" } });

    createSessionClient.mockReturnValue(importSession(null, false, null).client);
    expect(await importRfafTeam({ teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(network).not.toHaveBeenCalled();
    expect(coach.rpc).not.toHaveBeenCalledWith("import_team_from_source", expect.anything());
  });

  it("reports whether the team already has stored links to an admin", async () => {
    createSessionClient.mockReturnValue(importSession({ id: ADMIN_ID }, true, STORED).client);
    expect(await rfafSourceStatus(TEAM_ID)).toEqual({ ok: true, value: { hasSource: true } });

    createSessionClient.mockReturnValue(importSession({ id: ADMIN_ID }, true, null).client);
    expect(await rfafSourceStatus(TEAM_ID)).toEqual({ ok: true, value: { hasSource: false } });
  });

  it("a blank contact ends as misconfigured with no request and no import RPC (RI-11)", async () => {
    const admin = importSession({ id: ADMIN_ID }, true, STORED);
    createSessionClient.mockReturnValue(admin.client);
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    vi.stubEnv("RFAF_CONTACT", "");

    expect(await importRfafTeam({ teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "import", reason: "misconfigured" } });
    expect(network).not.toHaveBeenCalled();
    expect(admin.rpc).not.toHaveBeenCalledWith("import_team_from_source", expect.anything());
  });

  it("a legacy team with invalid posted links stops before any request (RO-1 S2)", async () => {
    createSessionClient.mockReturnValue(importSession({ id: ADMIN_ID }, true, null).client);
    const network = vi.fn();
    vi.stubGlobal("fetch", network);

    expect(await importRfafTeam({ teamId: TEAM_ID, calendarUrl: "https://evil.example/c", teamUrl: "https://evil.example/t" })).toEqual({
      ok: false,
      error: {
        kind: "invalid",
        issues: [
          { field: "calendarUrl", code: "invalid" },
          { field: "teamUrl", code: "invalid" },
        ],
      },
    });
    expect(network).not.toHaveBeenCalled();
  });
});

describe("composition RFAF refresh wiring", () => {
  const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
  const CALENDAR =
    "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9";
  const TEAM_PAGE = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796";
  const STORED = { calendar_url: CALENDAR, team_url: TEAM_PAGE };
  const FIXTURES = join(__dirname, "..", "infrastructure", "rfaf", "__fixtures__");
  const EMPTY_STATE = { players: [], matches: [] };

  function refreshSession(user: { id: string } | null, isAdmin: boolean, source: typeof STORED | null) {
    const rpc = vi.fn(async (fn: string): Promise<{ data: unknown; error: null }> => ({
      data: fn === "is_club_admin" ? isAdmin : fn === "team_source_state" ? EMPTY_STATE : null,
      error: null,
    }));
    const rowFor = (table: string) => (table === "teams" ? { id: TEAM_ID, name: "Benjamin A", format: FORMAT_PRESETS.F7 } : source);
    const client = {
      auth: { getUser: async () => ({ data: { user }, error: user ? null : { status: 401 } }) },
      rpc,
      from: (table: string) => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rowFor(table), error: null }) }) }),
        insert: vi.fn(async () => ({ error: null })),
      }),
    };
    return { client, rpc };
  }

  /** Answers each page with a same-host redirect first (as the real site does), then the fixture. */
  function rfafNetwork() {
    const urls: string[] = [];
    const headers: Record<string, string>[] = [];
    const stub = vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      urls.push(url);
      headers.push(init.headers);
      if (urls.filter((u) => u === url).length % 2 === 1) {
        return new Response(null, { status: 302, headers: { Location: url, "Set-Cookie": "sid=1; Path=/" } });
      }
      const name = new URL(url).pathname.endsWith("NFG_VisEquipos") ? "team.html" : "calendar.html";
      return new Response(new Uint8Array(readFileSync(join(FIXTURES, name))));
    });
    return { stub, urls, headers };
  }

  beforeEach(() => {
    createAdminAuthClient.mockReset();
    createSessionClient.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("refuses a coach and a missing session before any network, state read or write (RR-1)", async () => {
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    const coach = refreshSession({ id: "coach" }, false, STORED);
    createSessionClient.mockReturnValue(coach.client);

    expect(await refreshRfafTeam({ teamId: TEAM_ID, step: "preview" })).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await refreshRfafTeam({ teamId: TEAM_ID, step: "confirm", fingerprint: "x" })).toEqual({ ok: false, error: { kind: "forbidden" } });
    createSessionClient.mockReturnValue(refreshSession(null, false, null).client);
    expect(await refreshRfafTeam({ teamId: TEAM_ID, step: "preview" })).toEqual({ ok: false, error: { kind: "unauthenticated" } });

    expect(network).not.toHaveBeenCalled();
    expect(coach.rpc).not.toHaveBeenCalledWith("team_source_state", expect.anything());
    expect(coach.rpc).not.toHaveBeenCalledWith("import_team_from_source", expect.anything());
  });

  it("a team without stored links answers no-source with zero requests (RR-13 S2)", async () => {
    const admin = refreshSession({ id: ADMIN_ID }, true, null);
    createSessionClient.mockReturnValue(admin.client);
    const network = vi.fn();
    vi.stubGlobal("fetch", network);

    expect(await refreshRfafTeam({ teamId: TEAM_ID, step: "preview" })).toEqual({ ok: false, error: { kind: "no-source" } });
    expect(network).not.toHaveBeenCalled();
    expect(admin.rpc).not.toHaveBeenCalledWith("team_source_state", expect.anything());
  });

  it("a blank RFAF_CONTACT is misconfigured with zero requests, state reads and writes (RR-15 S3)", async () => {
    const admin = refreshSession({ id: ADMIN_ID }, true, STORED);
    createSessionClient.mockReturnValue(admin.client);
    const network = vi.fn();
    vi.stubGlobal("fetch", network);
    vi.stubEnv("RFAF_CONTACT", "");

    expect(await refreshRfafTeam({ teamId: TEAM_ID, step: "preview" })).toEqual({ ok: false, error: { kind: "import", reason: "misconfigured" } });
    expect(network).not.toHaveBeenCalled();
    expect(admin.rpc).not.toHaveBeenCalledWith("team_source_state", expect.anything());
    expect(admin.rpc).not.toHaveBeenCalledWith("import_team_from_source", expect.anything());
  });

  it("previews with 4 requests, an honest User-Agent and a SHA-256 fingerprint, then applies the same writes on confirm", async () => {
    const admin = refreshSession({ id: ADMIN_ID }, true, STORED);
    createSessionClient.mockReturnValue(admin.client);
    const network = rfafNetwork();
    vi.stubGlobal("fetch", network.stub);
    vi.stubEnv("RFAF_CONTACT", "club@example.test");

    const preview = await refreshRfafTeam({ teamId: TEAM_ID, step: "preview" });

    if (!preview.ok || preview.value.kind !== "preview") throw new Error("expected a preview");
    expect(preview.value.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(preview.value.plan.additions.players.length).toBeGreaterThan(0);
    expect(network.urls).toEqual([TEAM_PAGE, TEAM_PAGE, CALENDAR, CALENDAR]);
    expect(network.headers.every((h) => h["User-Agent"] === "gestiona-equipo/0.1 (club@example.test) automated-client")).toBe(true);
    expect(admin.rpc).toHaveBeenCalledWith("team_source_state", { p_team_id: TEAM_ID });
    expect(admin.rpc).not.toHaveBeenCalledWith("import_team_from_source", expect.anything());

    admin.rpc.mockImplementation(async (fn: string) => ({
      data:
        fn === "is_club_admin"
          ? true
          : fn === "team_source_state"
            ? EMPTY_STATE
            : { players_added: 5, players_linked: 0, players_skipped: 0, matches_added: 2, matches_linked: 0, matches_skipped: 0 },
      error: null,
    }));
    const done = await refreshRfafTeam({ teamId: TEAM_ID, step: "confirm", fingerprint: preview.value.fingerprint });

    expect(done.ok && done.value.kind).toBe("done");
    expect(network.urls).toHaveLength(8);
    expect(admin.rpc).toHaveBeenCalledWith("import_team_from_source", expect.objectContaining({ p_team_id: TEAM_ID }));
  });
});
