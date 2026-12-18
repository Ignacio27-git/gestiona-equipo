import { afterEach, describe, expect, it, vi } from "vitest";

import type { TeamCatalog, TeamSourceLinks } from "@/application/access/admin-ports";
import type { Viewer } from "@/application/access/viewer";
import { err, ok } from "@/domain/shared/result";
import { FORMAT_PRESETS } from "@/domain/team";

import {
  ImporterError,
  type ImportCounts,
  type ImportedFixture,
  type ImporterFailure,
  type SourceRef,
  type TeamImporter,
  type TeamImportSource,
  type TeamImportStore,
  type TeamSourceField,
  type TeamSourceStore,
  type TeamSourceValidator,
} from "./team-importer";
import { SourceAlreadyRegistered } from "./source-registration";
import { importTeamFromSource, teamSourceStatus, type TeamImportDeps } from "./team-import";

const ADMIN: Viewer = { userId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", isClubAdmin: true };
const COACH: Viewer = { userId: "11111111-1111-1111-1111-111111111111", isClubAdmin: false };
const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";

const GOOD: TeamSourceLinks = { calendarUrl: "https://good.test/calendar", teamUrl: "https://good.test/team" };
const STORED: TeamSourceLinks = { calendarUrl: "https://good.test/stored-calendar", teamUrl: "https://good.test/stored-team" };

const COUNTS: ImportCounts = { playersAdded: 2, playersLinked: 4, playersSkipped: 1, matchesAdded: 3, matchesLinked: 5, matchesSkipped: 0 };

const FIXTURES: ImportedFixture[] = [
  { round: 1, date: "2026-10-04", time: "10:00", opponent: "Rival CF", isHome: true },
  { round: 2, date: null, time: null, opponent: "Sin fecha CD", isHome: false },
];

function setup(options: { players?: { name: string; shirtNumber: number | null }[]; fixtures?: ImportedFixture[]; stored?: TeamSourceLinks | null; team?: boolean; importError?: unknown; addError?: unknown; storeError?: unknown } = {}) {
  const order: string[] = [];
  const validator = {
    check: vi.fn((source: TeamImportSource) => {
      const fields: TeamSourceField[] = [];
      if (!source.calendarUrl.startsWith("https://good.test/")) fields.push("calendarUrl");
      if (!source.teamUrl.startsWith("https://good.test/")) fields.push("teamUrl");
      return fields.length > 0 ? err(fields) : ok({ calendarUrl: source.calendarUrl.trim(), teamUrl: source.teamUrl.trim() });
    }),
  } satisfies TeamSourceValidator;
  const importer = {
    importTeam: vi.fn<TeamImporter["importTeam"]>(async () => {
      order.push("fetch");
      if (options.importError !== undefined) throw options.importError;
      return {
        squad: {
          teamRef: "ref" as SourceRef,
          teamName: "Benjamín Fixture",
          players: options.players ?? [
            { name: "Lucía Secreta", shirtNumber: 7 },
            { name: "Marta Reservada", shirtNumber: null },
          ],
        },
        fixtures: options.fixtures ?? FIXTURES,
      };
    }),
  };
  const teams = {
    find: vi.fn(async (id: string) => (options.team === false ? null : { id, name: "Benjamín A", format: FORMAT_PRESETS.F7 })),
  } as unknown as TeamCatalog;
  const sources = {
    find: vi.fn(async () => (options.stored === undefined ? null : options.stored)),
    add: vi.fn(async () => {
      order.push("add");
      if (options.addError !== undefined) throw options.addError;
    }),
  } satisfies TeamSourceStore;
  const imports = {
    importTeam: vi.fn<TeamImportStore["importTeam"]>(async () => {
      order.push("rpc");
      if (options.storeError !== undefined) throw options.storeError;
      return COUNTS;
    }),
  };
  const deps: TeamImportDeps = { validator, importer, teams, sources, imports };
  return { deps, validator, importer, teams, sources, imports, order };
}

afterEach(() => vi.restoreAllMocks());

describe("teamSourceStatus", () => {
  it("tells an admin whether the team already has links, and refuses everyone else before any port", async () => {
    const stored = setup({ stored: STORED });
    const bare = setup();

    expect(await teamSourceStatus(stored.deps, ADMIN, TEAM_ID)).toEqual(ok({ hasSource: true }));
    expect(await teamSourceStatus(bare.deps, ADMIN, TEAM_ID)).toEqual(ok({ hasSource: false }));

    const refused = setup();
    expect(await teamSourceStatus(refused.deps, COACH, TEAM_ID)).toEqual(err({ kind: "forbidden" }));
    expect(await teamSourceStatus(refused.deps, null, TEAM_ID)).toEqual(err({ kind: "unauthenticated" }));
    expect(refused.sources.find).not.toHaveBeenCalled();
  });

  it("rejects a malformed team id without reading anything", async () => {
    const { deps, sources } = setup();

    expect(await teamSourceStatus(deps, ADMIN, "nope")).toEqual(err({ kind: "invalid", issues: [{ field: "teamId", code: "invalid" }] }));
    expect(sources.find).not.toHaveBeenCalled();
  });
});

describe("importTeamFromSource", () => {
  it("refuses a coach and a missing session before any port runs (RI-1)", async () => {
    const { deps, teams, sources, importer, imports, validator } = setup({ stored: STORED });

    expect(await importTeamFromSource(deps, COACH, { teamId: TEAM_ID })).toEqual(err({ kind: "forbidden" }));
    expect(await importTeamFromSource(deps, null, { teamId: TEAM_ID })).toEqual(err({ kind: "unauthenticated" }));
    for (const port of [teams.find, sources.find, sources.add, importer.importTeam, imports.importTeam, validator.check]) {
      expect(port).not.toHaveBeenCalled();
    }
  });

  it("rejects a malformed team id and reports an unknown team, both without any RFAF call", async () => {
    const bad = setup({ stored: STORED });
    expect(await importTeamFromSource(bad.deps, ADMIN, { teamId: "x" })).toEqual(
      err({ kind: "invalid", issues: [{ field: "teamId", code: "invalid" }] }),
    );
    const missing = setup({ stored: STORED, team: false });
    expect(await importTeamFromSource(missing.deps, ADMIN, { teamId: TEAM_ID })).toEqual(err({ kind: "not-found" }));
    expect(bad.importer.importTeam).not.toHaveBeenCalled();
    expect(missing.importer.importTeam).not.toHaveBeenCalled();
  });

  it("imports with the stored links, ignoring the posted ones, and never writes the source again (RI-13 S2)", async () => {
    const { deps, importer, sources, imports, order } = setup({ stored: STORED });

    const result = await importTeamFromSource(deps, ADMIN, {
      teamId: TEAM_ID,
      calendarUrl: "https://evil.test/c",
      teamUrl: "https://evil.test/t",
    });

    expect(result).toEqual(ok({ ...COUNTS, fixturesWithoutDate: 1, linksAlreadyRegistered: false }));
    expect(importer.importTeam).toHaveBeenCalledTimes(1);
    expect(importer.importTeam).toHaveBeenCalledWith(STORED);
    expect(sources.add).not.toHaveBeenCalled();
    expect(order).toEqual(["fetch", "rpc"]);
    expect(imports.importTeam).toHaveBeenCalledWith(TEAM_ID, {
      players: [
        { name: "Lucía Secreta", sourceRef: "p:lucia secreta" },
        { name: "Marta Reservada", sourceRef: "p:marta reservada" },
      ],
      matches: [{ opponent: "Rival CF", isHome: true, date: "2026-10-04", round: 1, sourceRef: "m:1:h:rival cf" }],
    });
  });

  it("asks a legacy team for both links: invalid ones stop before any fetch or write (RO-1 S2)", async () => {
    const { deps, importer, sources, imports } = setup();

    expect(await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID, calendarUrl: "nope", teamUrl: "https://good.test/team" })).toEqual(
      err({ kind: "invalid", issues: [{ field: "calendarUrl", code: "invalid" }] }),
    );
    expect(await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID })).toEqual(
      err({
        kind: "invalid",
        issues: [
          { field: "calendarUrl", code: "invalid" },
          { field: "teamUrl", code: "invalid" },
        ],
      }),
    );
    expect(importer.importTeam).not.toHaveBeenCalled();
    expect(sources.add).not.toHaveBeenCalled();
    expect(imports.importTeam).not.toHaveBeenCalled();
  });

  it("saves new links only after the fetch succeeded and before the write (RO-1 S1)", async () => {
    const { deps, sources, order, importer } = setup();

    const result = await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID, ...GOOD });

    expect(result).toEqual(ok({ ...COUNTS, fixturesWithoutDate: 1, linksAlreadyRegistered: false }));
    expect(order).toEqual(["fetch", "add", "rpc"]);
    expect(importer.importTeam).toHaveBeenCalledWith(GOOD);
    expect(sources.add).toHaveBeenCalledWith(TEAM_ID, GOOD);
  });

  it("does not save links the RFAF rejected (RO-1)", async () => {
    const { deps, sources, imports } = setup({ importError: new ImporterError("unavailable", "boom") });

    const result = await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID, ...GOOD });

    expect(result).toEqual(err({ kind: "import", reason: "unavailable" }));
    expect(sources.add).not.toHaveBeenCalled();
    expect(imports.importTeam).not.toHaveBeenCalled();
  });

  it("goes on when the links were registered in the meantime (23505 race), without overwriting", async () => {
    const { deps, sources, imports } = setup({ addError: new SourceAlreadyRegistered() });

    const result = await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID, ...GOOD });

    expect(result).toEqual(ok({ ...COUNTS, fixturesWithoutDate: 1, linksAlreadyRegistered: true }));
    expect(sources.add).toHaveBeenCalledTimes(1);
    expect(imports.importTeam).toHaveBeenCalledTimes(1);
  });

  it("does not flag the links as already registered on a normal import (RO-1 S3)", async () => {
    const fresh = setup();
    const stored = setup({ stored: STORED });

    const first = await importTeamFromSource(fresh.deps, ADMIN, { teamId: TEAM_ID, ...GOOD });
    const second = await importTeamFromSource(stored.deps, ADMIN, { teamId: TEAM_ID });

    expect(first.ok && first.value.linksAlreadyRegistered).toBe(false);
    expect(second.ok && second.value.linksAlreadyRegistered).toBe(false);
  });

  it("counts blank players and blank-opponent fixtures as skipped on top of the database counts", async () => {
    const { deps, imports } = setup({
      stored: STORED,
      players: [
        { name: "  ", shirtNumber: null },
        { name: "", shirtNumber: null },
        { name: "Lucía Secreta", shirtNumber: null },
      ],
      fixtures: [
        { round: 1, date: "2026-10-04", time: null, opponent: " ", isHome: true },
        { round: 2, date: "2026-10-11", time: null, opponent: "Rival CF", isHome: true },
      ],
    });

    const result = await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID });

    expect(imports.importTeam).toHaveBeenCalledWith(TEAM_ID, {
      players: [{ name: "Lucía Secreta", sourceRef: "p:lucia secreta" }],
      matches: [{ opponent: "Rival CF", isHome: true, date: "2026-10-11", round: 2, sourceRef: "m:2:h:rival cf" }],
    });
    expect(result).toEqual(
      ok({ ...COUNTS, playersSkipped: 1 + 2, matchesSkipped: 0 + 1, fixturesWithoutDate: 0, linksAlreadyRegistered: false }),
    );
  });

  it.each<ImporterFailure>(["blocked", "limit-exceeded", "misconfigured", "unavailable", "unexpected-page"])(
    "maps the %s importer error to an import failure and never calls the database (RI-11)",
    async (reason) => {
      const { deps, imports, sources } = setup({ stored: STORED, importError: new ImporterError(reason, "Lucía Secreta leaked") });

      const result = await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID });

      expect(result).toEqual(err({ kind: "import", reason }));
      expect(JSON.stringify(result)).not.toContain("Lucía");
      expect(imports.importTeam).not.toHaveBeenCalled();
      expect(sources.add).not.toHaveBeenCalled();
    },
  );

  it("falls back to unavailable for an importer reason it does not know", async () => {
    const { deps } = setup({ stored: STORED, importError: new ImporterError("weird" as ImporterFailure, "x") });

    expect(await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID })).toEqual(err({ kind: "import", reason: "unavailable" }));
  });

  it("turns an unexpected error into a generic failure that carries no names (RI-10, RI-11)", async () => {
    const fetchBoom = setup({ stored: STORED, importError: new Error("Lucía Secreta exploded") });
    const dbBoom = setup({ stored: STORED, storeError: new Error("Marta Reservada exploded") });

    for (const { deps, imports } of [fetchBoom, dbBoom]) {
      const result = await importTeamFromSource(deps, ADMIN, { teamId: TEAM_ID });
      expect(result).toEqual(err({ kind: "unavailable" }));
      expect(JSON.stringify(result)).not.toMatch(/Lucía|Marta/);
      expect(imports.importTeam).toHaveBeenCalledTimes(imports === fetchBoom.imports ? 0 : 1);
    }
  });
});
