import type { KitId } from "@/domain/team";
import type { Player, PlayerId } from "./player";
import { POSITIONS } from "./position";

/** Squad sort modes: stored (manual) order, position either way, or shirt number of one kit. */
export const SORT_MODES = ["manual", "position", "position-desc", "number"] as const;

export type SortMode = (typeof SORT_MODES)[number];

/** Players without a position (or without a number) always sort last; ties keep the given order. */
function positionRank(player: Player): number {
  return player.position === undefined ? Number.POSITIVE_INFINITY : POSITIONS.indexOf(player.position);
}

function sortedBy(players: readonly Player[], compare: (a: Player, b: Player) => number): Player[] {
  return players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => compare(a.player, b.player) || a.index - b.index)
    .map(({ player }) => player);
}

const rankCompare = (a: number, b: number): number => {
  if (a === b) return 0;
  return a < b ? -1 : 1;
};

export function sortSquad(players: readonly Player[], mode: SortMode, kitId?: KitId): Player[] {
  switch (mode) {
    case "position":
      return sortedBy(players, (a, b) => rankCompare(positionRank(a), positionRank(b)));
    case "position-desc":
      return sortedBy(players, (a, b) => {
        const [ra, rb] = [positionRank(a), positionRank(b)];
        if (ra === rb) return 0;
        if (ra === Number.POSITIVE_INFINITY) return 1;
        if (rb === Number.POSITIVE_INFINITY) return -1;
        return rb - ra;
      });
    case "number": {
      if (kitId === undefined) return [...players];
      const numberOf = (player: Player) => player.shirtNumbers[kitId] ?? Number.POSITIVE_INFINITY;
      return sortedBy(players, (a, b) => rankCompare(numberOf(a), numberOf(b)));
    }
    default:
      return [...players];
  }
}

/** Swaps an id with its neighbour; edges and unknown ids leave the order as it was. */
export function moveInOrder(order: readonly PlayerId[], id: PlayerId, direction: "up" | "down"): PlayerId[] {
  const result = [...order];
  const from = result.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from === -1 || to < 0 || to >= result.length) return result;
  [result[from], result[to]] = [result[to] as PlayerId, result[from] as PlayerId];
  return result;
}

/** Other players that already wear `number` in `kitId`: a non-blocking warning (D-32). */
export function numberClashes(
  players: readonly Player[],
  kitId: KitId,
  number: number,
  exceptPlayerId?: PlayerId,
): Player[] {
  return players.filter((player) => player.id !== exceptPlayerId && player.shirtNumbers[kitId] === number);
}
