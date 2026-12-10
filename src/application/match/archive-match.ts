import { parseUuid } from "@/application/access/admin-guard";
import type { Viewer } from "@/application/access/viewer";
import { asTeamMember } from "@/application/team/guard";
import type { TeamResult } from "@/application/team/ports";
import { err, ok } from "@/domain/shared/result";

import type { MatchDeps } from "./ports";

type MatchInput = { teamId: unknown; matchId: unknown };

/**
 * Archives a match (there is no delete). Idempotent: an already archived match is left untouched, so its
 * archive time never moves. An unknown match, or one of another team, is `not-found`.
 */
export function archiveMatch(deps: MatchDeps, viewer: Viewer | null, input: MatchInput): Promise<TeamResult<void>> {
  return setArchived(deps, viewer, input, true);
}

export function setArchived(
  deps: MatchDeps,
  viewer: Viewer | null,
  input: MatchInput,
  archived: boolean,
): Promise<TeamResult<void>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const matchId = parseUuid(input.matchId);
    const stored = matchId === null ? null : await deps.matches.find(team.id, matchId);
    if (matchId === null || stored === null) return err({ kind: "not-found" });
    if (stored.archived === archived) return ok(undefined);
    if (archived) await deps.matches.archive(team.id, matchId);
    else await deps.matches.restore(team.id, matchId);
    return ok(undefined);
  });
}
