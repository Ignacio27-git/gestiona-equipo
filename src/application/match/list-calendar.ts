import type { Viewer } from "@/application/access/viewer";
import { asTeamMember } from "@/application/team/guard";
import type { TeamDetails, TeamResult } from "@/application/team/ports";
import { splitCalendar, type Match } from "@/domain/match";
import { ok } from "@/domain/shared/result";

import { madridDate } from "./madrid-time";
import type { MatchDeps } from "./ports";

export interface CalendarView {
  /** Team with its active and archived kits, so a match's kit resolves by id even once archived. */
  readonly team: TeamDetails;
  readonly upcoming: readonly Match[];
  readonly played: readonly Match[];
  /** Archived matches, most recent first; they appear in neither section. */
  readonly archived: readonly Match[];
}

/** Later than any match date: ordering archived matches most recent first reuses the played ordering. */
const FAR_FUTURE = "9999-12-31";

/** The calendar of a team as any member sees it; "today" is the Madrid day of the injected clock. */
export function listCalendar(deps: MatchDeps, viewer: Viewer | null, teamId: unknown): Promise<TeamResult<CalendarView>> {
  return asTeamMember(deps, viewer, teamId, async (team) => {
    const [active, archived] = await Promise.all([
      deps.matches.list(team.id, { archived: false }),
      deps.matches.list(team.id, { archived: true }),
    ]);
    const { upcoming, played } = splitCalendar(active, madridDate(deps.clock.now()));
    return ok({ team, upcoming, played, archived: splitCalendar(archived, FAR_FUTURE).played });
  });
}
