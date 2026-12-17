import { findFormation, type Formation, type FormationId, type LineupSlot } from "@/domain/formation";
import type { MatchEvent } from "@/domain/match/events";
import type { PlayerId } from "@/domain/player";

/** Who stands in which slot of the current formation; slots are listed in formation slot order, empty slots are absent. */
export interface SlotLayout {
  readonly formationId: FormationId;
  readonly slots: readonly LineupSlot[];
}

/** The tactical events: they move players between slots and never touch minutes, clock or score. */
export type TacticEvent = Extract<MatchEvent, { readonly type: "formation-changed" | "positions-swapped" | "player-moved" }>;

/** Why a stored tactical event had no effect when the fold met it (a D-10 warning, never a rejection). */
export type TacticIgnoredReason =
  | "not-started"
  | "no-layout"
  | "unknown-formation"
  | "slots-mismatch"
  | "not-on-field"
  | "slot-unavailable";

function sortInFormation(formation: Formation, slots: readonly LineupSlot[]): LineupSlot[] {
  const order = new Map(formation.slots.map((slot, index) => [slot.id, index]));
  return slots
    .map((entry) => ({ slotId: entry.slotId, playerId: entry.playerId }))
    .sort((a, b) => (order.get(a.slotId) as number) - (order.get(b.slotId) as number));
}

/**
 * The layout a lineup stores, or null for a legacy lineup (no pair) or a formation the format does not know. Stored data
 * is never trusted: entries with an unknown slot, or repeating a slot or a player, are dropped (first one wins).
 */
export function layoutFromLineup(
  lineup: { readonly formationId?: FormationId; readonly slots?: readonly LineupSlot[] },
  playersOnField: number,
): SlotLayout | null {
  if (lineup.formationId === undefined || !Array.isArray(lineup.slots)) return null;
  const formation = findFormation(lineup.formationId, playersOnField);
  if (formation === undefined) return null;
  const known = new Set(formation.slots.map((slot) => slot.id));
  const seenSlots = new Set<string>();
  const seenPlayers = new Set<string>();
  const kept: LineupSlot[] = [];
  for (const entry of lineup.slots) {
    if (!known.has(entry.slotId) || seenSlots.has(entry.slotId) || seenPlayers.has(entry.playerId)) continue;
    seenSlots.add(entry.slotId);
    seenPlayers.add(entry.playerId);
    kept.push(entry);
  }
  return { formationId: formation.id, slots: sortInFormation(formation, kept) };
}

/**
 * Keeps the layout in step with who is present: slotted players that are not present are dropped, present players
 * without a slot take the free slots (slot order, present order). Overflow beyond the slots stays unslotted.
 */
export function reconcileLayout(layout: SlotLayout, present: readonly PlayerId[], playersOnField: number): SlotLayout {
  const formation = findFormation(layout.formationId, playersOnField);
  if (formation === undefined) return layout;
  const here = new Set(present);
  const kept = layout.slots.filter((entry) => here.has(entry.playerId));
  const seated = new Set(kept.map((entry) => entry.playerId));
  const taken = new Set(kept.map((entry) => entry.slotId));
  const free = formation.slots.filter((slot) => !taken.has(slot.id));
  const added: LineupSlot[] = [];
  for (const playerId of here) {
    if (seated.has(playerId)) continue;
    const slot = free.shift();
    if (slot === undefined) break;
    added.push({ slotId: slot.id, playerId });
  }
  return { formationId: formation.id, slots: sortInFormation(formation, [...kept, ...added]) };
}

/** A substitution: the incoming player takes the slot the outgoing one holds, then the layout is reconciled with `present`. */
export function substituteInLayout(
  layout: SlotLayout | null,
  outPlayerId: PlayerId,
  inPlayerId: PlayerId,
  present: readonly PlayerId[],
  playersOnField: number,
): SlotLayout | null {
  if (layout === null) return null;
  const slots = layout.slots
    .filter((entry) => entry.playerId !== inPlayerId)
    .map((entry) => (entry.playerId === outPlayerId ? { slotId: entry.slotId, playerId: inPlayerId } : entry));
  return reconcileLayout({ formationId: layout.formationId, slots }, present, playersOnField);
}

export interface TacticOutcome {
  readonly layout: SlotLayout | null;
  readonly ignored: TacticIgnoredReason | null;
}

const ignore = (layout: SlotLayout | null, reason: TacticIgnoredReason): TacticOutcome => ({ layout, ignored: reason });

function applyFormationChange(
  layout: SlotLayout | null,
  event: Extract<TacticEvent, { readonly type: "formation-changed" }>,
  present: readonly PlayerId[],
  playersOnField: number,
): TacticOutcome {
  const formation = findFormation(event.formationId, playersOnField);
  if (formation === undefined) return ignore(layout, "unknown-formation");
  if (!Array.isArray(event.slots)) return ignore(layout, "slots-mismatch");
  const known = new Set(formation.slots.map((slot) => slot.id));
  const slotIds = new Set(event.slots.map((entry) => entry.slotId));
  const players = new Set(event.slots.map((entry) => entry.playerId));
  const here = new Set(present);
  const valid =
    event.slots.every((entry) => known.has(entry.slotId)) &&
    slotIds.size === event.slots.length &&
    players.size === event.slots.length &&
    players.size === here.size &&
    [...players].every((playerId) => here.has(playerId));
  if (!valid) return ignore(layout, "slots-mismatch");
  return { layout: { formationId: formation.id, slots: sortInFormation(formation, event.slots) }, ignored: null };
}

/**
 * Applies one tactical event to a layout. `present` is the on-field set once the match started. An event that does not fit
 * leaves the layout as it is and says why; nothing here throws or rejects. The inputs are never mutated.
 */
export function applyTactic(
  layout: SlotLayout | null,
  event: TacticEvent,
  present: readonly PlayerId[],
  started: boolean,
  playersOnField: number,
): TacticOutcome {
  if (!started) return ignore(layout, "not-started");
  if (event.type === "formation-changed") return applyFormationChange(layout, event, present, playersOnField);
  if (layout === null) return ignore(layout, "no-layout");
  const formation = findFormation(layout.formationId, playersOnField);
  if (formation === undefined) return ignore(layout, "unknown-formation");
  const here = new Set(present);
  const slotOf = (playerId: PlayerId) => layout.slots.find((entry) => entry.playerId === playerId);

  if (event.type === "positions-swapped") {
    const first = slotOf(event.firstPlayerId);
    const second = slotOf(event.secondPlayerId);
    if (!first || !second || !here.has(event.firstPlayerId) || !here.has(event.secondPlayerId)) return ignore(layout, "not-on-field");
    if (first.slotId === second.slotId) return ignore(layout, "slot-unavailable");
    const slots = layout.slots.map((entry) => {
      if (entry.slotId === first.slotId) return { slotId: entry.slotId, playerId: event.secondPlayerId };
      if (entry.slotId === second.slotId) return { slotId: entry.slotId, playerId: event.firstPlayerId };
      return entry;
    });
    return { layout: { formationId: layout.formationId, slots: sortInFormation(formation, slots) }, ignored: null };
  }

  const mover = slotOf(event.playerId);
  if (!mover || !here.has(event.playerId)) return ignore(layout, "not-on-field");
  const exists = formation.slots.some((slot) => slot.id === event.slotId);
  if (!exists || layout.slots.some((entry) => entry.slotId === event.slotId)) return ignore(layout, "slot-unavailable");
  const slots = layout.slots.map((entry) => (entry.playerId === event.playerId ? { slotId: event.slotId, playerId: entry.playerId } : entry));
  return { layout: { formationId: layout.formationId, slots: sortInFormation(formation, slots) }, ignored: null };
}
