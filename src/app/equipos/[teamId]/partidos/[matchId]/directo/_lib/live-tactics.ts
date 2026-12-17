import type { PitchSelection } from "@/app/_components/formation/pitch-selection";
import type { DropTarget, MagnetPick } from "@/app/_components/magnet/use-magnet-drag";
import type { LiveFormation } from "@/application/match/live-view";
import { remapLayout } from "@/application/team/presentation";
import type { Formation, FormationId, LineupSlot, SlotId } from "@/domain/formation";
import type { PlayerId } from "@/domain/player";

/** The body of a tactical event as the console makes it: the id and instant come from `record`. */
export type TacticDraft =
  | { readonly type: "formation-changed"; readonly formationId: FormationId; readonly slots: readonly LineupSlot[] }
  | { readonly type: "positions-swapped"; readonly firstPlayerId: PlayerId; readonly secondPlayerId: PlayerId }
  | { readonly type: "player-moved"; readonly playerId: PlayerId; readonly slotId: SlotId };

/**
 * What the console lets a drag do right now. `before-kickoff` keeps only the 1.8 bench-to-pitch drag, `live` also
 * allows pitch-to-pitch (swap) and pitch-to-free-slot (move), `closed` allows nothing (match over, previewing).
 * `pitchSlots` is false while the console falls back to the plain list, where there is nothing to swap.
 */
export interface DragContext {
  readonly mode: "before-kickoff" | "live" | "closed";
  readonly pitchSlots: boolean;
  readonly free: ReadonlySet<SlotId>;
}

const isPitchOrBench = (place: string): place is "pitch" | "bench" => place === "pitch" || place === "bench";

/** Which drops the console accepts: pitch and bench trade places; from kickoff also pitch onto pitch and onto a free slot. */
export function dragAccepted(from: MagnetPick, onto: DropTarget, context: DragContext): boolean {
  if (context.mode === "closed" || !isPitchOrBench(from.place)) return false;
  if (onto.place === "slot") return context.mode === "live" && context.pitchSlots && from.place === "pitch" && context.free.has(onto.slotId);
  if (!isPitchOrBench(onto.place)) return false;
  if (from.place !== onto.place) return true;
  return from.place === "pitch" && context.mode === "live" && context.pitchSlots;
}

/** The tactical event a formed selection stands for, or null (a substitution has its own bar, a bench pick and a slot is nothing). */
export function selectionEvent(selection: PitchSelection): TacticDraft | null {
  if (selection.kind === "swap") return { type: "positions-swapped", firstPlayerId: selection.first, secondPlayerId: selection.second };
  if (selection.kind === "move" && selection.pick.place === "pitch") {
    return { type: "player-moved", playerId: selection.pick.playerId, slotId: selection.slotId };
  }
  return null;
}

/** The full layout a formation change would give (the same remap the fold stores), in the new formation's slot order. */
export function previewLayout(current: Formation, slots: readonly LineupSlot[], next: Formation): LineupSlot[] {
  return remapLayout(current, slots, next).slots;
}

export const formationChangeEvent = (formationId: FormationId, slots: readonly LineupSlot[]): TacticDraft => ({
  type: "formation-changed",
  formationId,
  slots,
});

/** A legacy lineup shows a derived layout; before its first swap or move the console records that pair so replays do not depend on deriving it. */
export const materialiseEvent = (formation: LiveFormation): TacticDraft => formationChangeEvent(formation.formationId, formation.slots);

/** The slots of the formation nobody stands in. */
export function freeSlotIds(formation: Formation, slots: readonly LineupSlot[]): ReadonlySet<SlotId> {
  const taken = new Set(slots.map((entry) => entry.slotId));
  return new Set(formation.slots.filter((slot) => !taken.has(slot.id)).map((slot) => slot.id));
}

/**
 * Who stands where for the pitch, or null when someone on the pitch has no slot (then the console falls back to the
 * plain list, so nobody on the field disappears). Slots of players that are not on the pitch are left out.
 */
export function slotOccupants<Row extends { readonly id: PlayerId }>(
  formation: Formation,
  slots: readonly LineupSlot[],
  rows: readonly Row[],
): { slotId: SlotId; player: Row }[] | null {
  const known = new Set(formation.slots.map((slot) => slot.id));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const occupants = slots.flatMap((entry) => {
    const row = byId.get(entry.playerId);
    return row !== undefined && known.has(entry.slotId) ? [{ slotId: entry.slotId, player: row }] : [];
  });
  return occupants.length === rows.length ? occupants : null;
}
