import type { Viewer } from "@/application/access/viewer";
import type { FieldError } from "@/domain/shared/field-error";
import { ok } from "@/domain/shared/result";
import { changeTeamFormat, renameTeam, type Team } from "@/domain/team";

import { asTeamAdmin, asTeamMember, invalidFields } from "./guard";
import type { TeamDeps, TeamDetails, TeamResult } from "./ports";

/** The team as the management screens read it; any member (or the club admin) may load it. */
export function loadTeam(deps: TeamDeps, viewer: Viewer | null, teamId: unknown): Promise<TeamResult<TeamDetails>> {
  return asTeamMember(deps, viewer, teamId, async (team) => ok(team));
}

/** The domain aggregate of a loaded team: the domain only knows its active kits. */
export function toDomainTeam(details: TeamDetails): Team {
  return { id: details.id, name: details.name, format: details.format, kits: details.kits };
}

/**
 * Club admin only (TFS-1): name, format and substitution rules, validated by the domain. Matches already
 * played keep the format they were created with; nothing here touches them (TFS-4).
 */
export function saveTeamSettings(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; name: unknown; format: unknown },
): Promise<TeamResult<void>> {
  return asTeamAdmin(deps, viewer, input.teamId, async (details) => {
    const team = toDomainTeam(details);
    const errors: FieldError[] = [];
    const renamed = renameTeam(team, input.name as string);
    if (!renamed.ok) errors.push(...renamed.error);
    const reformatted = changeTeamFormat(team, input.format as Team["format"]);
    if (!reformatted.ok) errors.push(...reformatted.error);
    if (!renamed.ok || !reformatted.ok) return invalidFields(...errors);

    await deps.team.updateSettings(details.id, { name: renamed.value.name, format: reformatted.value.format });
    return ok(undefined);
  });
}

