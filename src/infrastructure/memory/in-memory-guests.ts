import type { MatchGuestStore } from "@/application/match/live-ports";
import type { GuestPlayer } from "@/domain/player";

interface Row {
  readonly teamId: string;
  readonly guest: GuestPlayer;
}

/**
 * In-memory `MatchGuestStore` for tests and development. It follows the port contract: guests are scoped by
 * team and match, listed in insertion order, an existing id is refused and values are copied in both directions.
 * There is no edit or remove.
 */
export function createInMemoryGuests(): MatchGuestStore {
  const rows: Row[] = [];

  return {
    async list(teamId, matchId) {
      return rows
        .filter((row) => row.teamId === teamId && row.guest.matchId === matchId)
        .map((row) => structuredClone(row.guest));
    },
    async add(teamId, guest) {
      if (rows.some((row) => row.guest.id === guest.id)) throw new Error("duplicate");
      rows.push({ teamId, guest: structuredClone(guest) });
    },
  };
}
