import type { Viewer } from "@/application/access/viewer";
import { asTeamMember } from "@/application/team/guard";
import type { TeamDetails } from "@/application/team/ports";
import type { Match, MatchEvent, RecordedEvent } from "@/domain/match";
import type { GuestPlayer, Player } from "@/domain/player";
import { err, ok, type Result } from "@/domain/shared/result";
import { sameEventContent } from "@/domain/match";

import { activeMatch } from "./active-match";
import { checkAllowed } from "./event-allowlist";
import type { LiveFailure, LiveMatchDeps, LiveResult } from "./live-ports";
import { parseMatchEvent } from "./parse-event";
import { checkParticipants } from "./participants";
import { recordMatchEvent } from "./record-match-event";
import { RecordingClaimLostError } from "./recording-claim";

const NOT_FOUND = err({ kind: "not-found" as const });

export interface LiveMatchInput {
  readonly teamId: unknown;
  readonly matchId: unknown;
}

/** The fresh log, and whether the event was already stored (an exact retry) instead of appended by this call. */
export interface RecordedLog {
  readonly log: readonly RecordedEvent[];
  readonly replayed: boolean;
}

/**
 * Records one event of a live match and tells whether it was an exact retry. Order: the viewer and the match,
 * structure (`parseMatchEvent`), an exact retry of a stored event (idempotent success, D-12), the allowlist, who the
 * event names and finally the domain's append-time rules. Only these structural and authorization failures reject;
 * D-10 warnings (reentry, substitution limits, a player not on the field...) never do, they come out of the
 * projection (R1.6). The recording claim (MRC-5) is enforced by the store the caller builds: when it throws
 * `RecordingClaimLostError` the event is reported as `claim-lost`. The replay lookup runs first, so a stored event
 * is still recognized after a takeover.
 */
export function recordLiveEventDetailed(
  deps: LiveMatchDeps,
  viewer: Viewer | null,
  input: LiveMatchInput & { readonly event: unknown },
): Promise<LiveResult<RecordedLog>> {
  return asTeamMember<RecordedLog, LiveFailure>(deps, viewer, input.teamId, async (team) => {
    const match = await activeMatch(deps, team.id, input.matchId);
    if (match === null) return NOT_FOUND;

    const parsed = parseMatchEvent(input.event);
    if (!parsed.ok) return err({ kind: "invalid", issues: parsed.error });
    const event: MatchEvent = parsed.value;

    const log = await deps.events.list(match.id);
    const stored = log.find((record) => record.id === event.id);
    if (stored !== undefined && sameEventContent(stored, event)) return ok({ log, replayed: true });

    const allowed = checkAllowed(log, event);
    if (!allowed.ok) return allowed;
    const known = await checkParticipants(deps, team.id, match.id, event);
    if (!known.ok) return known;

    try {
      const recorded = await recordMatchEvent(deps.events, match.id, event, match.format);
      if (!recorded.ok) return err({ kind: "invalid", issues: recorded.error });
    } catch (error) {
      if (error instanceof RecordingClaimLostError) return err({ kind: "claim-lost" });
      throw error;
    }
    return ok({ log: await deps.events.list(match.id), replayed: false });
  });
}

/** Records one event of a live match and returns the fresh log (see {@link recordLiveEventDetailed}). */
export async function recordLiveEvent(
  deps: LiveMatchDeps,
  viewer: Viewer | null,
  input: LiveMatchInput & { readonly event: unknown },
): Promise<LiveResult<{ readonly log: readonly RecordedEvent[] }>> {
  const result = await recordLiveEventDetailed(deps, viewer, input);
  return result.ok ? ok({ log: result.value.log }) : result;
}

/** Everything the live screens render from: the match with its frozen format (D-37), its log, the squad and guests. */
export interface LiveMatchData {
  readonly team: TeamDetails;
  readonly match: Match;
  readonly log: readonly RecordedEvent[];
  /** Active players of the team in squad order. */
  readonly players: readonly Player[];
  /** Archived players: they may still be in a lineup, so the screens resolve their names too. */
  readonly archivedPlayers: readonly Player[];
  /** Guests of this match, in the order they were added. */
  readonly guests: readonly GuestPlayer[];
}

/** Loads the data of a live match; an unknown, foreign or archived match is `not-found`. */
export function loadLiveMatch(
  deps: LiveMatchDeps,
  viewer: Viewer | null,
  input: LiveMatchInput,
): Promise<Result<LiveMatchData, LiveFailure>> {
  return asTeamMember<LiveMatchData, LiveFailure>(deps, viewer, input.teamId, async (team) => {
    const match = await activeMatch(deps, team.id, input.matchId);
    if (match === null) return NOT_FOUND;
    const [log, players, archivedPlayers, guests] = await Promise.all([
      deps.events.list(match.id),
      deps.squad.listPlayers(team.id, { archived: false }),
      deps.squad.listPlayers(team.id, { archived: true }),
      deps.guests.list(team.id, match.id),
    ]);
    return ok({ team, match, log, players, archivedPlayers, guests });
  });
}
