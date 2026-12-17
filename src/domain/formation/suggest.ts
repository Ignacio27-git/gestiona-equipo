import type { Position } from "@/domain/player";
import type { Formation, FormationSlot, SlotId } from "./formation";

/**
 * Suggests where a player could stand: the free slots of their position, or every free slot when that position
 * has none free or is unknown (any slot is valid, D-08). It never rejects; empty only when no slot is free.
 */
export function suggestedSlots(
  formation: Formation,
  position?: Position,
  occupied: readonly SlotId[] = [],
): readonly FormationSlot[] {
  const taken = new Set(occupied);
  const free = formation.slots.filter((slot) => !taken.has(slot.id));
  const matching = position === undefined ? [] : free.filter((slot) => slot.role === position);
  return matching.length > 0 ? matching : free;
}
