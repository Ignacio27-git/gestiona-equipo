import { asAdmin, type AdminFailure, type AdminIssue, type AdminResult } from "@/application/access/admin-guard";
import type { TeamCatalog } from "@/application/access/admin-ports";
import { parseNewTeam, type NewTeamInput } from "@/application/access/team-admin";
import type { TeamSummary } from "@/application/access/team-summary";
import type { Viewer } from "@/application/access/viewer";
import { err, ok, type Result } from "@/domain/shared/result";

import {
  ImporterError,
  type ImportedFixture,
  type ImporterFailure,
  type TeamImporter,
  type TeamImportSource,
  type TeamSourceValidator,
} from "./team-importer";

/** The importer ended with one of the port's reasons. Nothing of the upstream error text is kept. */
export interface ImportFailure {
  readonly kind: "import";
  readonly reason: ImporterFailure;
}

export type PreviewFailure = AdminFailure | ImportFailure;

/** What the admin sees before confirming: names only, no shirt numbers and no source reference (RTO-8). */
export interface TeamPreview {
  readonly teamName: string;
  readonly players: readonly { readonly name: string }[];
  readonly fixtures: readonly ImportedFixture[];
}

export interface PreviewDeps {
  readonly validator: TeamSourceValidator;
  readonly importer: TeamImporter;
}

export interface CreateFromSourceDeps {
  readonly validator: TeamSourceValidator;
  readonly teams: TeamCatalog;
}

const REASONS: readonly ImporterFailure[] = ["blocked", "limit-exceeded", "misconfigured", "unavailable", "unexpected-page"];

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** An importer error as a failure value: an unknown reason is shown as `unavailable`; the message is dropped. */
export function importFailureOf(error: ImporterError): ImportFailure {
  return { kind: "import", reason: REASONS.includes(error.reason) ? error.reason : "unavailable" };
}

/** Both pasted links must pass the neutral validator; every wrong field is reported. */
export function checkLinks(
  validator: TeamSourceValidator,
  input: { calendarUrl: unknown; teamUrl: unknown },
): Result<TeamImportSource, AdminIssue[]> {
  const checked = validator.check({ calendarUrl: text(input.calendarUrl), teamUrl: text(input.teamUrl) });
  if (checked.ok) return ok(checked.value);
  return err(checked.error.map((field) => ({ field, code: "invalid" as const })));
}

/**
 * Admin only. Validates both links first (no request when either is wrong), then imports exactly once.
 * The result lives only in the response: nothing is stored or logged (RTO-3, RTO-8).
 */
export function previewTeamImport(
  deps: PreviewDeps,
  viewer: Viewer | null,
  input: { calendarUrl: unknown; teamUrl: unknown },
): Promise<Result<TeamPreview, PreviewFailure>> {
  return asAdmin<TeamPreview, ImportFailure>(viewer, async () => {
    const source = checkLinks(deps.validator, input);
    if (!source.ok) return err({ kind: "invalid", issues: source.error });
    try {
      const { squad, fixtures } = await deps.importer.importTeam(source.value);
      return ok({
        teamName: squad.teamName,
        players: squad.players.map((player) => ({ name: player.name })),
        fixtures,
      });
    } catch (error) {
      if (!(error instanceof ImporterError)) throw error;
      return err(importFailureOf(error));
    }
  });
}

/**
 * Admin only. Re-validates both links and creates team, first kit and source together. It never calls
 * the importer and reads only name, preset, kit and the two links from the form (RTO-5).
 */
export function createTeamFromSource(
  deps: CreateFromSourceDeps,
  viewer: Viewer | null,
  input: NewTeamInput & { calendarUrl: unknown; teamUrl: unknown },
): Promise<AdminResult<TeamSummary>> {
  return asAdmin(viewer, async () => {
    const parsed = parseNewTeam(input);
    const source = checkLinks(deps.validator, input);
    const issues = [...parsed.issues, ...(source.ok ? [] : source.error)];
    if (issues.length > 0 || parsed.team === null || !source.ok) return err({ kind: "invalid", issues });
    return ok(await deps.teams.createWithSource({ ...parsed.team, source: source.value }));
  });
}
