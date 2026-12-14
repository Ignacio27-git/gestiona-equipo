import { parseUuid } from "@/application/access/admin-guard";
import type { Viewer } from "@/application/access/viewer";
import { asTeamMember } from "@/application/team/guard";
import type { TeamDetails, TeamResult } from "@/application/team/ports";
import type { Match } from "@/domain/match";
import { err, ok } from "@/domain/shared/result";

import type { MatchDeps } from "./ports";

export interface MatchView {
  readonly team: TeamDetails;
  readonly match: Match;
  readonly archived: boolean;
}

/** One match of the team, archived or not; an unknown id or another team's match is `not-found`. */
export function getMatch(
  deps: MatchDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; matchId: unknown },
): Promise<TeamResult<MatchView>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const matchId = parseUuid(input.matchId);
    const stored = matchId === null ? null : await deps.matches.find(team.id, matchId);
    if (stored === null) return err({ kind: "not-found" });
    return ok({ team, match: stored.match, archived: stored.archived });
  });
}
