import { asAdmin, parseUuid, type AdminFailure } from "@/application/access/admin-guard";
import type { TeamCatalog } from "@/application/access/admin-ports";
import type { Viewer } from "@/application/access/viewer";
import { err, ok, type Result } from "@/domain/shared/result";

import { buildImportPayload } from "./import-payload";
import { refreshFingerprint } from "./refresh-fingerprint";
import { buildRefreshPlan, type RefreshPlan } from "./refresh-plan";
import { SourceStateDenied, SourceStateNotFound } from "./source-state-errors";
import {
  ImporterError,
  type ImportRows,
  type ImportSummary,
  type TeamImporter,
  type TeamImportStore,
  type TeamSourceState,
  type TeamSourceStore,
} from "./team-importer";
import { importFailureOf, type ImportFailure } from "./team-onboarding";

export interface TeamRefreshDeps {
  readonly importer: TeamImporter;
  readonly teams: TeamCatalog;
  readonly sources: TeamSourceStore;
  readonly state: TeamSourceState;
  readonly imports: TeamImportStore;
  /** SHA-256 hex in production; injected so the application layer stays free of runtime APIs. */
  readonly digest: (text: string) => string;
}

/** The team has no stored RFAF links, so there is nothing to refresh from (RR-13 S2). */
export interface NoSource {
  readonly kind: "no-source";
}

export type RefreshFailure = AdminFailure | ImportFailure | NoSource;

/**
 * What the admin sees: the plan to confirm (with the fingerprint to send back and whether it replaces a stale
 * one), or the summary of an applied refresh. Names live only in this response (RR-3).
 */
export type RefreshOutcome =
  | { readonly kind: "preview"; readonly plan: RefreshPlan; readonly fingerprint: string; readonly stale: boolean }
  | { readonly kind: "done"; readonly summary: ImportSummary };

interface Computed {
  readonly plan: RefreshPlan;
  readonly fingerprint: string;
  readonly rows: ImportRows;
  readonly blankPlayers: number;
  readonly blankMatches: number;
}

const invalidTeamId = (): Result<never, AdminFailure> =>
  err({ kind: "invalid", issues: [{ field: "teamId", code: "invalid" }] });

/**
 * One RFAF fetch with the stored links, the stored rows of the team, the pure plan and its fingerprint. Nothing
 * is written. Returns the failure to show, so preview and confirm share the exact same computation (RR-8).
 */
async function compute(deps: TeamRefreshDeps, teamId: string): Promise<Result<Computed, RefreshFailure>> {
  if ((await deps.teams.find(teamId)) === null) return err({ kind: "not-found" });
  const source = await deps.sources.find(teamId);
  if (source === null) return err({ kind: "no-source" });

  let imported;
  try {
    imported = await deps.importer.importTeam(source);
  } catch (error) {
    if (!(error instanceof ImporterError)) throw error;
    return err(importFailureOf(error));
  }

  const { fixturesWithoutDate, blankPlayers, blankMatches, ...rows } = buildImportPayload(imported.squad.players, imported.fixtures);
  let current;
  try {
    current = await deps.state.read(teamId);
  } catch (error) {
    if (error instanceof SourceStateNotFound) return err({ kind: "not-found" });
    if (error instanceof SourceStateDenied) return err({ kind: "forbidden" });
    throw error;
  }
  const plan = buildRefreshPlan({ players: rows.players, matches: rows.matches, fixturesWithoutDate }, current);
  return ok({ plan, fingerprint: refreshFingerprint(plan, deps.digest), rows, blankPlayers, blankMatches });
}

const hasWrites = (plan: RefreshPlan): boolean =>
  plan.additions.players.length + plan.additions.matches.length + plan.links.players.length + plan.links.matches.length > 0;

/** Admin only (RR-1). Reads and plans; never writes (RR-2). */
export function previewTeamRefresh(
  deps: TeamRefreshDeps,
  viewer: Viewer | null,
  input: { teamId: unknown },
): Promise<Result<RefreshOutcome, RefreshFailure>> {
  return asAdmin<RefreshOutcome, RefreshFailure>(viewer, async () => {
    const teamId = parseUuid(input.teamId);
    if (teamId === null) return invalidTeamId();
    const computed = await compute(deps, teamId);
    if (!computed.ok) return computed;
    const { plan, fingerprint } = computed.value;
    return ok({ kind: "preview", plan, fingerprint, stale: false });
  });
}

/**
 * Admin only. Never trusts the client: it fetches again and recomputes under the current rows, and only the
 * opaque fingerprint of the previewed writes is read from the request (RR-8). A different fingerprint, or no
 * fingerprint, writes nothing and returns the fresh plan. Warnings are not part of the fingerprint, so a change
 * that only affects them still applies. The whole payload goes to the same RPC as the 3.2 import, which decides
 * again under the team lock; its counts are the authoritative summary (RR-15).
 */
export function confirmTeamRefresh(
  deps: TeamRefreshDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; fingerprint: unknown },
): Promise<Result<RefreshOutcome, RefreshFailure>> {
  return asAdmin<RefreshOutcome, RefreshFailure>(viewer, async () => {
    const teamId = parseUuid(input.teamId);
    if (teamId === null) return invalidTeamId();
    const computed = await compute(deps, teamId);
    if (!computed.ok) return computed;
    const { plan, fingerprint, rows, blankPlayers, blankMatches } = computed.value;

    if (input.fingerprint !== fingerprint) return ok({ kind: "preview", plan, fingerprint, stale: true });
    if (!hasWrites(plan)) return ok({ kind: "preview", plan, fingerprint, stale: false });

    const counts = await deps.imports.importTeam(teamId, rows);
    return ok({
      kind: "done",
      summary: {
        ...counts,
        playersSkipped: counts.playersSkipped + blankPlayers,
        matchesSkipped: counts.matchesSkipped + blankMatches,
        fixturesWithoutDate: plan.fixturesWithoutDate,
        linksAlreadyRegistered: false,
      },
    });
  });
}
