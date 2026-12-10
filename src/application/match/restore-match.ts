import type { Viewer } from "@/application/access/viewer";
import type { TeamResult } from "@/application/team/ports";

import { setArchived } from "./archive-match";
import type { MatchDeps } from "./ports";

/** Brings an archived match back to the calendar. Idempotent for an active match; unknown is `not-found`. */
export function restoreMatch(
  deps: MatchDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; matchId: unknown },
): Promise<TeamResult<void>> {
  return setArchived(deps, viewer, input, false);
}
