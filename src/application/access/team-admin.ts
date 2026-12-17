import { err, ok } from "@/domain/shared/result";
import { NAME_MAX_LENGTH, trimmedOrNull } from "@/domain/shared/text-fields";
import {
  FORMAT_PRESET_IDS,
  getFormatPreset,
  validateMatchFormat,
  type FormatPresetId,
  type MatchFormat,
} from "@/domain/team";

import type { AdminDeps, CoachAccount, CoachRef } from "./admin-ports";
import { asAdmin, invalid, parseUuid, type AdminIssue, type AdminResult } from "./admin-guard";
import type { TeamSummary } from "./team-summary";
import type { Viewer } from "./viewer";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "es");

function isPresetId(value: unknown): value is FormatPresetId {
  return typeof value === "string" && (FORMAT_PRESET_IDS as readonly string[]).includes(value);
}

export function listTeams(deps: AdminDeps, viewer: Viewer | null): Promise<AdminResult<TeamSummary[]>> {
  return asAdmin(viewer, async () => ok((await deps.teams.listAll()).sort(byName)));
}

export type NewTeamInput = { name: unknown; preset: unknown; kitName: unknown };

/** The validated part shared by every way of creating a team: name, preset format and first kit name. */
export interface NewTeam {
  readonly name: string;
  readonly format: MatchFormat;
  readonly kitName: string;
}

/**
 * The format comes from a preset only (F7, F8, F11) and is validated by the domain before it is stored.
 * A team is born with its first kit (SMU-6): the kit name is required.
 */
export function parseNewTeam(input: NewTeamInput): { issues: AdminIssue[]; team: NewTeam | null } {
  const issues: AdminIssue[] = [];

  const name = trimmedOrNull(input.name);
  if (name === null) issues.push({ field: "name", code: "required" });
  else if (name.length > NAME_MAX_LENGTH) issues.push({ field: "name", code: "too-long", max: NAME_MAX_LENGTH });

  const format = isPresetId(input.preset) ? validateMatchFormat(getFormatPreset(input.preset)) : null;
  if (format === null || !format.ok) issues.push({ field: "format", code: "invalid" });

  const kitName = trimmedOrNull(input.kitName);
  if (kitName === null) issues.push({ field: "kitName", code: "required" });
  else if (kitName.length > NAME_MAX_LENGTH) issues.push({ field: "kitName", code: "too-long", max: NAME_MAX_LENGTH });

  if (issues.length > 0 || name === null || kitName === null || format === null || !format.ok) {
    return { issues, team: null };
  }
  return { issues, team: { name, format: format.value, kitName } };
}

export function createTeam(
  deps: AdminDeps,
  viewer: Viewer | null,
  input: NewTeamInput,
): Promise<AdminResult<TeamSummary>> {
  return asAdmin(viewer, async () => {
    const { issues, team } = parseNewTeam(input);
    if (team === null) return invalid(...issues);
    return ok(await deps.teams.create(team));
  });
}

export interface TeamAssignments {
  readonly team: TeamSummary;
  readonly members: readonly CoachRef[];
  /** Active accounts that are not on the team yet. Admins qualify: the roles are compatible (CA-10). */
  readonly available: readonly CoachAccount[];
}

export function teamAssignments(
  deps: AdminDeps,
  viewer: Viewer | null,
  teamId: unknown,
): Promise<AdminResult<TeamAssignments>> {
  return asAdmin(viewer, async () => {
    const id = parseUuid(teamId);
    if (id === null) return invalid({ field: "teamId", code: "invalid" });

    const team = await deps.teams.find(id);
    if (team === null) return err({ kind: "not-found" });

    const members = await deps.memberships.listForTeam(id);
    const memberIds = new Set(members.map((member) => member.userId));
    const available = (await deps.accounts.list())
      .filter((account) => account.active && !memberIds.has(account.userId))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "es"));
    return ok({ team, members: [...members].sort((a, b) => a.displayName.localeCompare(b.displayName, "es")), available });
  });
}

function parseAssignment(input: { teamId: unknown; userId: unknown }) {
  const teamId = parseUuid(input.teamId);
  const userId = parseUuid(input.userId);
  const issues: AdminIssue[] = [];
  if (teamId === null) issues.push({ field: "teamId", code: "invalid" });
  if (userId === null) issues.push({ field: "userId", code: "invalid" });
  return { teamId, userId, issues };
}

export function assignCoach(
  deps: AdminDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; userId: unknown },
): Promise<AdminResult<void>> {
  return asAdmin(viewer, async () => {
    const { teamId, userId, issues } = parseAssignment(input);
    if (teamId === null || userId === null) return invalid(...issues);

    if ((await deps.teams.find(teamId)) === null) return err({ kind: "not-found" });
    if ((await deps.accounts.get(userId)) === null) return err({ kind: "not-found" });

    await deps.memberships.assign(teamId, userId);
    return ok(undefined);
  });
}

export function removeCoach(
  deps: AdminDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; userId: unknown },
): Promise<AdminResult<void>> {
  return asAdmin(viewer, async () => {
    const { teamId, userId, issues } = parseAssignment(input);
    if (teamId === null || userId === null) return invalid(...issues);

    await deps.memberships.remove(teamId, userId);
    return ok(undefined);
  });
}
