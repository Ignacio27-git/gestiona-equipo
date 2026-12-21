import { parseUuid } from "@/application/access/admin-guard";
import type { Match } from "@/domain/match";

import type { MatchDeps } from "./ports";

/** The match must exist for this team and not be archived: only matches on the calendar can be played. */
export async function activeMatch(deps: MatchDeps, teamId: string, matchId: unknown): Promise<Match | null> {
  const id = parseUuid(matchId);
  const stored = id === null ? null : await deps.matches.find(teamId, id);
  return stored !== null && !stored.archived ? stored.match : null;
}
