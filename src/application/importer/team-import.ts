import { asAdmin, parseUuid, type AdminFailure } from "@/application/access/admin-guard";
import type { TeamCatalog } from "@/application/access/admin-ports";
import type { Viewer } from "@/application/access/viewer";
import { err, ok, type Result } from "@/domain/shared/result";

import { buildImportPayload } from "./import-payload";
import {
  ImporterError,
  type ImportSummary,
  type TeamImporter,
  type TeamImportStore,
  type TeamSourceStore,
  type TeamSourceValidator,
} from "./team-importer";
import { SourceAlreadyRegistered } from "./source-registration";
import { checkLinks, importFailureOf, type ImportFailure, type PreviewFailure } from "./team-onboarding";

export interface TeamImportDeps {
  readonly validator: TeamSourceValidator;
  readonly importer: TeamImporter;
  readonly teams: TeamCatalog;
  readonly sources: TeamSourceStore;
  readonly imports: TeamImportStore;
}

const invalidTeamId = (): Result<never, AdminFailure> =>
  err({ kind: "invalid", issues: [{ field: "teamId", code: "invalid" }] });

/** Admin only: does the team already have its RFAF links? Decides between the confirmation and the links form. */
export function teamSourceStatus(
  deps: Pick<TeamImportDeps, "sources">,
  viewer: Viewer | null,
  teamId: unknown,
): Promise<Result<{ hasSource: boolean }, AdminFailure>> {
  return asAdmin<{ hasSource: boolean }>(viewer, async () => {
    const id = parseUuid(teamId);
    if (id === null) return invalidTeamId();
    return ok({ hasSource: (await deps.sources.find(id)) !== null });
  });
}

/**
 * Admin only (RI-1). Stored links always win; a team without them must post both, validated by the 3.1
 * validator before anything is requested (RI-13, RO-1). One RFAF import, then new links are saved with a
 * plain INSERT (a lost race keeps the existing row), then one transactional RPC writes the rows. Every
 * importer error ends before any write (RI-11); an unexpected error becomes `unavailable` with no text (RI-10).
 */
export function importTeamFromSource(
  deps: TeamImportDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; calendarUrl?: unknown; teamUrl?: unknown },
): Promise<Result<ImportSummary, PreviewFailure>> {
  return asAdmin<ImportSummary, ImportFailure>(viewer, async () => {
    const teamId = parseUuid(input.teamId);
    if (teamId === null) return invalidTeamId();
    if ((await deps.teams.find(teamId)) === null) return err({ kind: "not-found" });

    const stored = await deps.sources.find(teamId);
    let source = stored;
    if (source === null) {
      const posted = checkLinks(deps.validator, { calendarUrl: input.calendarUrl, teamUrl: input.teamUrl });
      if (!posted.ok) return err({ kind: "invalid", issues: posted.error });
      source = posted.value;
    }

    let imported;
    try {
      imported = await deps.importer.importTeam(source);
    } catch (error) {
      if (!(error instanceof ImporterError)) throw error;
      return err(importFailureOf(error));
    }

    // Junk links that failed above are never saved; a concurrent registration keeps the first row.
    if (stored === null) {
      try {
        await deps.sources.add(teamId, source);
      } catch (error) {
        if (!(error instanceof SourceAlreadyRegistered)) throw error;
      }
    }

    const { fixturesWithoutDate, ...rows } = buildImportPayload(imported.squad.players, imported.fixtures);
    const counts = await deps.imports.importTeam(teamId, rows);
    return ok({ ...counts, fixturesWithoutDate });
  });
}
