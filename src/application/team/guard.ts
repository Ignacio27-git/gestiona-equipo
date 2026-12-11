import { parseUuid } from "@/application/access/admin-guard";
import type { Viewer } from "@/application/access/viewer";
import type { FieldError } from "@/domain/shared/field-error";
import { err, type Result } from "@/domain/shared/result";

import type { TeamDetails, TeamFailure, TeamResult, TeamStore } from "./ports";

export interface TeamGuardDeps {
  readonly team: TeamStore;
}

async function guarded<T, F>(body: () => Promise<Result<T, TeamFailure | F>>): Promise<Result<T, TeamFailure | F>> {
  try {
    return await body();
  } catch {
    return err({ kind: "unavailable" });
  }
}

/**
 * Runs `body` only for a signed-in viewer who can see the team. RLS is the single source of truth for
 * membership: a team the viewer cannot see answers `not-found`, the same as a missing one, so ids cannot
 * be enumerated. Refused calls reach no port; a thrown error becomes `unavailable` and its text is dropped.
 */
export async function asTeamMember<T, F = never>(
  deps: TeamGuardDeps,
  viewer: Viewer | null,
  teamId: unknown,
  body: (team: TeamDetails) => Promise<Result<T, TeamFailure | F>>,
): Promise<Result<T, TeamFailure | F>> {
  if (viewer === null) return err({ kind: "unauthenticated" });
  const id = parseUuid(teamId);
  if (id === null) return err({ kind: "not-found" });
  return guarded(async () => {
    const team = await deps.team.load(id);
    if (team === null) return err({ kind: "not-found" });
    return body(team);
  });
}

/** Like `asTeamMember`, and only for the club admin (team name, format and rules; TFS-1). */
export async function asTeamAdmin<T>(
  deps: TeamGuardDeps,
  viewer: Viewer | null,
  teamId: unknown,
  body: (team: TeamDetails) => Promise<TeamResult<T>>,
): Promise<TeamResult<T>> {
  if (viewer === null) return err({ kind: "unauthenticated" });
  if (!viewer.isClubAdmin) return err({ kind: "forbidden" });
  return asTeamMember(deps, viewer, teamId, body);
}

export function invalidFields(...issues: FieldError[]): TeamResult<never> {
  return err({ kind: "invalid", issues });
}
