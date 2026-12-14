import "server-only";

import type { MatchGuestStore } from "@/application/match/live-ports";
import { createGuest, type GuestPlayer } from "@/domain/player";

import { rowsOf, type QueryClient } from "./query-types";

function toGuest(row: Record<string, unknown>): GuestPlayer {
  // Rebuilding through the domain constructor re-validates the row (name, shirt number bounds).
  const built = createGuest({
    id: row.id as string,
    name: row.name as string,
    matchId: row.match_id as string,
    ...(row.shirt_number === null || row.shirt_number === undefined ? {} : { shirtNumber: row.shirt_number as number }),
  });
  if (!built.ok) throw new Error("Malformed guest row");
  return built.value;
}

/**
 * Guests of one match under the caller's session: RLS decides what is visible. Only SELECT and INSERT exist in the
 * database for this table, so there is no edit or remove here either (state decision 9).
 */
export function createMatchGuestStore(client: QueryClient): MatchGuestStore {
  return {
    async list(teamId, matchId) {
      const { data, error } = await client
        .from("match_guests")
        .select("id,match_id,name,shirt_number")
        .eq("team_id", teamId)
        .eq("match_id", matchId)
        .order("created_at", { ascending: true });
      if (error) throw new Error("Could not load the guests");
      return rowsOf(data).map(toGuest);
    },

    async add(teamId, guest) {
      const { error } = await client.from("match_guests").insert({
        id: guest.id,
        team_id: teamId,
        match_id: guest.matchId,
        name: guest.name,
        shirt_number: guest.shirtNumber ?? null,
      });
      if (error) throw new Error("Could not save the guest");
    },
  };
}
