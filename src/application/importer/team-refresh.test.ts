import { createHash } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { TeamCatalog, TeamSourceLinks } from "@/application/access/admin-ports";
import type { Viewer } from "@/application/access/viewer";
import { FORMAT_PRESETS } from "@/domain/team";

import { SourceStateNotFound } from "./source-state-errors";
import {
  ImporterError,
  type ImportCounts,
  type ImportedFixture,
  type ImportedPlayer,
  type SourceState,
  type SourceRef,
  type TeamImporter,
  type TeamImportStore,
  type TeamSourceState,
  type TeamSourceStore,
} from "./team-importer";
import { confirmTeamRefresh, previewTeamRefresh, type TeamRefreshDeps } from "./team-refresh";

const ADMIN: Viewer = { userId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", isClubAdmin: true };
const MEMBER: Viewer = { userId: "11111111-1111-1111-1111-111111111111", isClubAdmin: false };
const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const STORED: TeamSourceLinks = { calendarUrl: "https://good.test/calendar", teamUrl: "https://good.test/team" };

const COUNTS: ImportCounts = { playersAdded: 1, playersLinked: 1, playersSkipped: 2, matchesAdded: 1, matchesLinked: 0, matchesSkipped: 1 };

const PLAYERS: ImportedPlayer[] = [
  { name: "Lucía Secreta", shirtNumber: 7 },
  { name: "Marta Reservada", shirtNumber: null },
  { name: "   ", shirtNumber: null },
];
const FIXTURES: ImportedFixture[] = [
  { round: 1, date: "2027-01-10", time: "10:00", opponent: "Rival CF", isHome: true },
  { round: 2, date: null, time: null, opponent: "Sin fecha CD", isHome: false },
];

const EMPTY: SourceState = { players: [], matches: [] };

function setup(
  options: {
    stored?: TeamSourceLinks | null;
    team?: boolean;
    state?: () => SourceState;
    stateError?: unknown;
    importError?: unknown;
    players?: ImportedPlayer[];
  } = {},
) {
  let current: SourceState = options.state?.() ?? EMPTY;
  const importer = {
    importTeam: vi.fn<TeamImporter["importTeam"]>(async () => {
      if (options.importError !== undefined) throw options.importError;
      return {
        squad: { teamRef: "ref" as SourceRef, teamName: "Benjamín Fixture", players: options.players ?? PLAYERS },
        fixtures: FIXTURES,
      };
    }),
  };
  const teams = {
    find: vi.fn(async (id: string) => (options.team === false ? null : { id, name: "Benjamín A", format: FORMAT_PRESETS.F7 })),
  } as unknown as TeamCatalog;
  const sources = {
    find: vi.fn(async () => (options.stored === undefined ? STORED : options.stored)),
    add: vi.fn(async () => undefined),
  } satisfies TeamSourceStore;
  const state = {
    read: vi.fn<TeamSourceState["read"]>(async () => {
      if (options.stateError !== undefined) throw options.stateError;
      return current;
    }),
  };
  const imports = { importTeam: vi.fn<TeamImportStore["importTeam"]>(async () => COUNTS) };
  const deps: TeamRefreshDeps = {
    importer,
    teams,
    sources,
    state,
    imports,
    digest: (text) => createHash("sha256").update(text).digest("hex"),
  };
  return {
    deps,
    importer,
    teams,
    sources,
    state,
    imports,
    setState: (next: SourceState) => {
      current = next;
    },
  };
}

afterEach(() => vi.restoreAllMocks());

describe("access (RR-1 S1)", () => {
  it("refuses a team member and a missing session before any port runs, for preview and confirm", async () => {
    const { deps, teams, sources, importer, state, imports } = setup();

    expect(await previewTeamRefresh(deps, MEMBER, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await previewTeamRefresh(deps, null, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(await confirmTeamRefresh(deps, MEMBER, { teamId: TEAM_ID, fingerprint: "x" })).toEqual({ ok: false, error: { kind: "forbidden" } });
    for (const port of [teams.find, sources.find, importer.importTeam, state.read, imports.importTeam]) {
      expect(port).not.toHaveBeenCalled();
    }
  });

  it("rejects a malformed team id without reading anything", async () => {
    const { deps, sources } = setup();

    expect(await previewTeamRefresh(deps, ADMIN, { teamId: "nope" })).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "teamId", code: "invalid" }] },
    });
    expect(sources.find).not.toHaveBeenCalled();
  });

  it("reports an unknown team without any RFAF call", async () => {
    const { deps, importer } = setup({ team: false });

    expect(await previewTeamRefresh(deps, ADMIN, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(importer.importTeam).not.toHaveBeenCalled();
  });
});

describe("a team without stored links (RR-13 S2)", () => {
  it("answers no-source and never contacts the RFAF, at preview and at confirm", async () => {
    const { deps, importer, state, imports } = setup({ stored: null });

    expect(await previewTeamRefresh(deps, ADMIN, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "no-source" } });
    expect(await confirmTeamRefresh(deps, ADMIN, { teamId: TEAM_ID, fingerprint: "abc" })).toEqual({ ok: false, error: { kind: "no-source" } });
    expect(importer.importTeam).not.toHaveBeenCalled();
    expect(state.read).not.toHaveBeenCalled();
    expect(imports.importTeam).not.toHaveBeenCalled();
  });
});

describe("preview (RR-2)", () => {
  it("fetches once with the stored links, returns the plan with a fingerprint and writes nothing", async () => {
    const { deps, importer, state, imports, sources } = setup();

    const result = await previewTeamRefresh(deps, ADMIN, { teamId: TEAM_ID });

    expect(result.ok).toBe(true);
    if (!result.ok || result.value.kind !== "preview") throw new Error("expected a preview");
    expect(importer.importTeam).toHaveBeenCalledTimes(1);
    expect(importer.importTeam).toHaveBeenCalledWith(STORED);
    expect(state.read).toHaveBeenCalledWith(TEAM_ID);
    expect(result.value.stale).toBe(false);
    expect(result.value.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(result.value.plan.additions.players).toEqual([
      { name: "Lucía Secreta", sourceRef: "p:lucia secreta" },
      { name: "Marta Reservada", sourceRef: "p:marta reservada" },
    ]);
    expect(result.value.plan.additions.matches).toEqual([
      { opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 1, sourceRef: "m:1:h:rival cf" },
    ]);
    expect(result.value.plan.fixturesWithoutDate).toBe(1);
    expect(imports.importTeam).not.toHaveBeenCalled();
    expect(sources.add).not.toHaveBeenCalled();
  });

  it("links an existing unlinked player instead of adding it", async () => {
    const { deps } = setup({
      state: () => ({ players: [{ id: "p1", name: "lucia  secreta", sourceRef: null, archived: false }], matches: [] }),
    });

    const result = await previewTeamRefresh(deps, ADMIN, { teamId: TEAM_ID });

    if (!result.ok || result.value.kind !== "preview") throw new Error("expected a preview");
    expect(result.value.plan.links.players).toEqual([{ id: "p1", name: "lucia  secreta", sourceRef: "p:lucia secreta" }]);
    expect(result.value.plan.additions.players.map((p) => p.name)).toEqual(["Marta Reservada"]);
  });

  it.each<ImporterError["reason"]>(["blocked", "limit-exceeded", "misconfigured", "unavailable", "unexpected-page"])(
    "maps the %s importer error to an import failure with zero writes (RR-9 S1)",
    async (reason) => {
      const { deps, imports, state } = setup({ importError: new ImporterError(reason, "secret upstream text") });

      expect(await previewTeamRefresh(deps, ADMIN, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "import", reason } });
      expect(state.read).not.toHaveBeenCalled();
      expect(imports.importTeam).not.toHaveBeenCalled();
    },
  );

  it("shows an unknown importer reason as unavailable", async () => {
    const { deps } = setup({ importError: new ImporterError("weird" as never, "x") });

    expect(await previewTeamRefresh(deps, ADMIN, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "import", reason: "unavailable" } });
  });

  it("turns an unexpected failure into unavailable without text, and a vanished team into not-found", async () => {
    const boom = setup({ stateError: new Error("Lucía Secreta in a stack") });
    const gone = setup({ stateError: new SourceStateNotFound() });

    expect(await previewTeamRefresh(boom.deps, ADMIN, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "unavailable" } });
    expect(await previewTeamRefresh(gone.deps, ADMIN, { teamId: TEAM_ID })).toEqual({ ok: false, error: { kind: "not-found" } });
  });

  it("writes no name to the console (RR-3 S1)", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    const { deps } = setup();

    await previewTeamRefresh(deps, ADMIN, { teamId: TEAM_ID });
    await confirmTeamRefresh(deps, ADMIN, { teamId: TEAM_ID, fingerprint: "stale" });

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("confirm (RR-8)", () => {
  async function previewed(h: ReturnType<typeof setup>) {
    const preview = await previewTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID });
    if (!preview.ok || preview.value.kind !== "preview") throw new Error("expected a preview");
    return preview.value.fingerprint;
  }

  it("re-fetches, recomputes and applies when the fingerprint is equal, sending the payload with refs (RR-8 S1)", async () => {
    const h = setup();
    const fingerprint = await previewed(h);

    const result = await confirmTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID, fingerprint });

    expect(h.importer.importTeam).toHaveBeenCalledTimes(2);
    expect(h.imports.importTeam).toHaveBeenCalledTimes(1);
    expect(h.imports.importTeam).toHaveBeenCalledWith(TEAM_ID, {
      players: [
        { name: "Lucía Secreta", sourceRef: "p:lucia secreta" },
        { name: "Marta Reservada", sourceRef: "p:marta reservada" },
      ],
      matches: [{ opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 1, sourceRef: "m:1:h:rival cf" }],
    });
    expect(result).toEqual({
      ok: true,
      value: {
        kind: "done",
        summary: { ...COUNTS, playersSkipped: COUNTS.playersSkipped + 1, fixturesWithoutDate: 1, linksAlreadyRegistered: false },
      },
    });
  });

  it("writes nothing and returns a fresh preview when additions or links changed (RR-8 S2, S6)", async () => {
    const h = setup();
    const fingerprint = await previewed(h);
    h.setState({ players: [{ id: "p9", name: "Lucía Secreta", sourceRef: null, archived: false }], matches: [] });

    const result = await confirmTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID, fingerprint });

    expect(h.imports.importTeam).not.toHaveBeenCalled();
    if (!result.ok || result.value.kind !== "preview") throw new Error("expected a fresh preview");
    expect(result.value.stale).toBe(true);
    expect(result.value.fingerprint).not.toBe(fingerprint);
    expect(result.value.plan.links.players).toEqual([{ id: "p9", name: "Lucía Secreta", sourceRef: "p:lucia secreta" }]);
  });

  it("proceeds when only the warnings changed (RR-8 S3)", async () => {
    const h = setup();
    const fingerprint = await previewed(h);
    h.setState({ players: [{ id: "p9", name: "Gone Player", sourceRef: "p:gone player", archived: false }], matches: [] });

    const result = await confirmTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID, fingerprint });

    expect(h.imports.importTeam).toHaveBeenCalledTimes(1);
    expect(result.ok && result.value.kind).toBe("done");
  });

  it("ignores any players, fixtures or plan sent by the client and reads only the fingerprint (RR-8 S4)", async () => {
    const h = setup();
    const fingerprint = await previewed(h);
    const forged = { teamId: TEAM_ID, fingerprint, players: [{ name: "Injected" }], fixtures: [{ opponent: "Injected" }], plan: { additions: [] } };

    await confirmTeamRefresh(h.deps, ADMIN, forged as never);

    const [, rows] = h.imports.importTeam.mock.calls[0] ?? [];
    expect(JSON.stringify(rows)).not.toContain("Injected");
    expect(rows?.players.map((p) => p.name)).toEqual(["Lucía Secreta", "Marta Reservada"]);
  });

  it("a missing or blank fingerprint is a stale confirmation: nothing is written", async () => {
    const h = setup();

    const result = await confirmTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID, fingerprint: undefined as never });

    expect(h.imports.importTeam).not.toHaveBeenCalled();
    expect(result.ok && result.value.kind === "preview" && result.value.stale).toBe(true);
  });

  it("writes nothing when there is nothing to apply, even with a matching fingerprint", async () => {
    const h = setup({ players: [] });
    h.importer.importTeam.mockResolvedValue({
      squad: { teamRef: "ref" as SourceRef, teamName: "T", players: [] },
      fixtures: [],
    });
    const fingerprint = await previewed(h);

    const result = await confirmTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID, fingerprint });

    expect(h.imports.importTeam).not.toHaveBeenCalled();
    expect(result.ok && result.value.kind).toBe("preview");
  });

  it("maps an importer error at confirm to a failure with zero writes (RR-9 S1)", async () => {
    const h = setup();
    const fingerprint = await previewed(h);
    h.importer.importTeam.mockRejectedValueOnce(new ImporterError("blocked", "text"));

    expect(await confirmTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID, fingerprint })).toEqual({
      ok: false,
      error: { kind: "import", reason: "blocked" },
    });
    expect(h.imports.importTeam).not.toHaveBeenCalled();
  });

  it("turns a database failure at apply into unavailable (RR-9)", async () => {
    const h = setup();
    const fingerprint = await previewed(h);
    h.imports.importTeam.mockRejectedValueOnce(new Error("Lucía Secreta violated a constraint"));

    expect(await confirmTeamRefresh(h.deps, ADMIN, { teamId: TEAM_ID, fingerprint })).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});
