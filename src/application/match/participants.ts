import { assertNever, type MatchEvent, type MatchId } from "@/domain/match";
import type { PlayerId } from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";

import type { LiveFailure, LiveMatchDeps } from "./live-ports";

type ParticipantDeps = Pick<LiveMatchDeps, "guests" | "squad">;

type Field = "playerId" | "scorer";

/** The players an event names, with the field a refusal should point at. */
function playersOf(event: MatchEvent): { field: Field; id: PlayerId }[] {
  switch (event.type) {
    case "lineup-set":
      return [...event.starters, ...event.bench].map((id) => ({ field: "playerId", id }));
    case "substitution":
    case "late-substitution":
      return [event.outPlayerId, event.inPlayerId].map((id) => ({ field: "playerId", id }));
    case "bench-player-added":
    case "bench-player-removed":
    case "player-moved":
      return [{ field: "playerId", id: event.playerId }];
    case "positions-swapped":
      return [event.firstPlayerId, event.secondPlayerId].map((id) => ({ field: "playerId", id }));
    case "formation-changed":
      return event.slots.map((entry) => ({ field: "playerId", id: entry.playerId }));
    case "goal-scored":
      // an opponent own goal has no scorer, so there is nothing to look up (MG3.4)
      return event.scorer === undefined ? [] : [{ field: "scorer", id: event.scorer }];
    case "opponent-goal-scored":
    case "period-started":
    case "clock-paused":
    case "clock-resumed":
    case "period-ended":
    case "void":
      return [];
    default:
      return assertNever(event);
  }
}

const unknownPlayer = (...fields: Field[]): LiveFailure => ({
  kind: "invalid",
  issues: [...new Set(fields)].map((field): FieldError => ({ field, code: "unknown-player" })),
});

/**
 * Structural and authorization check of who an event names: a player of the team (active or archived, because a
 * lineup may still hold someone archived later) or a guest of THIS match. Anything else is `unknown-player`. This is
 * not the D-10 warning `scorer-not-on-field`, which stays non-blocking (R3.4).
 */
export async function checkParticipants(
  deps: ParticipantDeps,
  teamId: string,
  matchId: MatchId,
  event: MatchEvent,
): Promise<Result<MatchEvent, LiveFailure>> {
  const named = playersOf(event);
  if (named.length === 0) return ok(event);

  const guestIds = new Set((await deps.guests.list(teamId, matchId)).map((guest) => guest.id));
  const unknownFields: Field[] = [];
  for (const id of new Set(named.map((entry) => entry.id))) {
    if (guestIds.has(id) || (await deps.squad.findPlayer(teamId, id)) !== null) continue;
    unknownFields.push(...named.filter((entry) => entry.id === id).map((entry) => entry.field));
  }
  return unknownFields.length === 0 ? ok(event) : err(unknownPlayer(...unknownFields));
}

/**
 * Accepts a scorer only when it is a player of the team or a guest of this same match (R3.1-R3.2). A thin wrapper over
 * {@link checkParticipants}, the single path the goal action uses (AD10).
 */
export async function validateScorer(
  deps: ParticipantDeps,
  teamId: string,
  matchId: MatchId,
  scorer: unknown,
): Promise<Result<PlayerId, LiveFailure>> {
  if (typeof scorer !== "string" || scorer === "") return err(unknownPlayer("scorer"));
  const checked = await checkParticipants(deps, teamId, matchId, { id: "scorer-check", at: 0, type: "goal-scored", scorer });
  return checked.ok ? ok(scorer) : checked;
}
