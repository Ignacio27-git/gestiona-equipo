import { parseUuid } from "@/application/access/admin-guard";
import type { Viewer } from "@/application/access/viewer";
import { asTeamMember, invalidFields } from "@/application/team/guard";
import type { TeamResult } from "@/application/team/ports";
import { createGuest, type GuestPlayer } from "@/domain/player";
import { err, ok } from "@/domain/shared/result";

import type { LiveFailure, LiveMatchDeps, LiveResult } from "./live-ports";

type GuestsDeps = Pick<LiveMatchDeps, "team" | "matches" | "events" | "guests" | "newId">;

export interface AddGuestInput {
  readonly teamId: unknown;
  readonly matchId: unknown;
  readonly name: unknown;
  /** Absent, `undefined` or `null` means the guest has no shirt number. */
  readonly shirtNumber?: unknown;
}

const NOT_FOUND = err({ kind: "not-found" as const });

/** The match must exist for this team and not be archived: guests belong to a match on the calendar. */
async function activeMatchId(deps: GuestsDeps, teamId: string, matchId: unknown): Promise<string | null> {
  const id = parseUuid(matchId);
  const stored = id === null ? null : await deps.matches.find(teamId, id);
  return id !== null && stored !== null && !stored.archived ? id : null;
}

/**
 * Creates a guest of one match (D-32), only from the lineup screen before kickoff: once any `period-started`
 * is in the log the guest set is fixed and the answer is `match-started` (A4). The server enforces the same rule
 * as the UI. Nothing is stored unless the name and the optional shirt number are valid.
 */
export function addGuest(deps: GuestsDeps, viewer: Viewer | null, input: AddGuestInput): Promise<LiveResult<GuestPlayer>> {
  return asTeamMember<GuestPlayer, LiveFailure>(deps, viewer, input.teamId, async (team) => {
    const matchId = await activeMatchId(deps, team.id, input.matchId);
    if (matchId === null) return NOT_FOUND;

    const log = await deps.events.list(matchId);
    if (log.some((event) => event.type === "period-started")) return err({ kind: "match-started" });

    const guest = createGuest({
      id: deps.newId(),
      name: input.name as string,
      matchId,
      ...(input.shirtNumber === undefined || input.shirtNumber === null ? {} : { shirtNumber: input.shirtNumber as number }),
    });
    if (!guest.ok) return invalidFields(...guest.error);

    await deps.guests.add(team.id, guest.value);
    return ok(guest.value);
  });
}

/** The guests of one match in the order they were added; an unknown or archived match is `not-found`. */
export function listGuests(
  deps: GuestsDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; matchId: unknown },
): Promise<TeamResult<GuestPlayer[]>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const matchId = await activeMatchId(deps, team.id, input.matchId);
    if (matchId === null) return NOT_FOUND;
    return ok(await deps.guests.list(team.id, matchId));
  });
}
