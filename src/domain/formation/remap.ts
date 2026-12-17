import type { PlayerId, Position } from "@/domain/player";
import type { Formation, LineupSlot } from "./formation";

/** A player to place and the role hint used to pick a slot (null when there is none). */
export interface RemapPlayer {
  readonly playerId: PlayerId;
  readonly role: Position | null;
}

export interface RemapResult {
  readonly slots: LineupSlot[];
  /** Players beyond the slot count, in input order; always empty for N or fewer players. */
  readonly unplaced: PlayerId[];
}

/**
 * Places players into a formation: the goalkeeper-role player takes the gk slot, then players take free slots of
 * their role (input order against slot order) and the rest fill the remaining free slots in slot order.
 * Pure and deterministic; the result lists slots in formation slot order.
 */
export function remapToFormation(target: Formation, players: readonly RemapPlayer[]): RemapResult {
  const free = [...target.slots];
  const placed = new Map<PlayerId, string>();
  const take = (player: RemapPlayer, slotIndex: number): void => {
    const [slot] = free.splice(slotIndex, 1);
    if (slot) placed.set(player.playerId, slot.id);
  };

  const keeper = players.find((player) => player.role === "GK");
  const keeperSlot = free.findIndex((slot) => slot.role === "GK");
  if (keeper && keeperSlot >= 0) take(keeper, keeperSlot);

  for (const player of players) {
    if (placed.has(player.playerId) || player.role === null) continue;
    const index = free.findIndex((slot) => slot.role === player.role);
    if (index >= 0) take(player, index);
  }
  for (const player of players) {
    if (placed.has(player.playerId) || free.length === 0) continue;
    take(player, 0);
  }

  const order = new Map(target.slots.map((slot, index) => [slot.id, index]));
  const slots = [...placed].map(([playerId, slotId]) => ({ slotId, playerId }));
  slots.sort((a, b) => (order.get(a.slotId) as number) - (order.get(b.slotId) as number));
  const unplaced = players.filter((player) => !placed.has(player.playerId)).map((player) => player.playerId);
  return { slots, unplaced };
}

/**
 * Moves a layout to another formation of the same size: players are taken in the previous formation's slot order and the
 * role of the slot each one leaves is the hint, so everybody on the pitch keeps a slot (an unknown slot gives no hint).
 */
export function remapLayout(previous: Formation, slots: readonly LineupSlot[], next: Formation): RemapResult {
  const order = new Map(previous.slots.map((slot, index) => [slot.id, index]));
  const role = new Map(previous.slots.map((slot) => [slot.id, slot.role]));
  const players = [...slots]
    .sort((a, b) => (order.get(a.slotId) ?? 0) - (order.get(b.slotId) ?? 0))
    .map((entry) => ({ playerId: entry.playerId, role: role.get(entry.slotId) ?? null }));
  return remapToFormation(next, players);
}
