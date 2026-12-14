import { parseUuid } from "@/application/access/admin-guard";
import type { Viewer } from "@/application/access/viewer";
import { asTeamMember } from "@/application/team/guard";
import type { TeamResult } from "@/application/team/ports";
import { err, ok } from "@/domain/shared/result";

import type { LiveMatchDeps } from "./live-ports";
import { liveRoster } from "./live-view";
import { buildMinutesReport, type MinutesReportResult } from "./minutes-report";

/**
 * The minutes report of one match of the team, archived or not (the report only reads). `not-ended` while any period
 * of the frozen format is still to be played. An unknown match, or one of another team, is `not-found`.
 */
export function getMatchReport(
  deps: LiveMatchDeps,
  viewer: Viewer | null,
  input: { readonly teamId: unknown; readonly matchId: unknown },
): Promise<TeamResult<MinutesReportResult>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const matchId = parseUuid(input.matchId);
    const stored = matchId === null ? null : await deps.matches.find(team.id, matchId);
    if (stored === null) return err({ kind: "not-found" });
    const { match } = stored;
    const [log, players, archivedPlayers, guests] = await Promise.all([
      deps.events.list(match.id),
      deps.squad.listPlayers(team.id, { archived: false }),
      deps.squad.listPlayers(team.id, { archived: true }),
      deps.guests.list(team.id, match.id),
    ]);
    return ok(
      buildMinutesReport({
        log,
        format: match.format,
        roster: liveRoster({ kitId: match.kitId, players, archivedPlayers, guests }),
        meta: {
          ownName: team.name,
          rivalName: match.opponent,
          date: match.date,
          kickoffAt: match.kickoffAt,
          competition: match.competition,
          round: match.round,
        },
      }),
    );
  });
}
