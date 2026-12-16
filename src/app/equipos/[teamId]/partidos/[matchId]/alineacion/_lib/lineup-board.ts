import type { PitchSelection } from "@/app/_components/formation/pitch-selection";
import { defaultFormationFor, findFormation, FORMATIONS, remapToFormation } from "@/application/team/presentation";
import type { Formation, FormationId, LineupSlot, SlotId } from "@/domain/formation";
import type { PlayerId, Position } from "@/domain/player";

/** What the board needs to know about a candidate: who and, when known, the D-08 position suggestion. */
export interface BoardCandidate {
  readonly id: PlayerId;
  readonly position?: Position;
}

/** The lineup being edited. A candidate in neither `slots` nor `bench` is «No viene». Order here is not the event's. */
export interface LineupBoard {
  readonly formationId: FormationId;
  readonly slots: readonly LineupSlot[];
  readonly bench: readonly PlayerId[];
}

/** The stored lineup the editor starts from; the pair is absent in a legacy-shaped one. */
export interface StoredLineup {
  readonly starters: readonly PlayerId[];
  readonly bench: readonly PlayerId[];
  readonly formationId?: FormationId;
  readonly slots?: readonly LineupSlot[];
}

/** The body of a `lineup-set` event (the editor always sends the pair). */
export interface LineupBody {
  readonly starters: PlayerId[];
  readonly bench: PlayerId[];
  readonly formationId: FormationId;
  readonly slots: LineupSlot[];
}

/**
 * The board to start from: a stored pair as it is; a legacy lineup auto-placed in the default formation by position
 * (extras beyond the slots go to the bench, only in the editor); a new lineup with empty slots. Null when the format
 * has no formations.
 */
export function initialBoard(playersOnField: number, candidates: readonly BoardCandidate[], initial: StoredLineup | null): LineupBoard | null {
  const fallback = defaultFormationFor(playersOnField);
  if (!fallback) return null;
  if (!initial) return { formationId: fallback.id, slots: [], bench: [] };

  const offered = new Set(candidates.map((candidate) => candidate.id));
  const stored = initial.formationId !== undefined && initial.slots ? findFormation(initial.formationId, playersOnField) : undefined;
  if (stored && initial.slots) {
    const slots = initial.slots.filter((slot) => offered.has(slot.playerId));
    const seated = new Set(slots.map((slot) => slot.playerId));
    return { formationId: stored.id, slots, bench: initial.bench.filter((id) => offered.has(id) && !seated.has(id)) };
  }

  const position = new Map(candidates.map((candidate) => [candidate.id, candidate.position ?? null]));
  const starters = initial.starters.filter((id) => offered.has(id)).map((playerId) => ({ playerId, role: position.get(playerId) ?? null }));
  const { slots, unplaced } = remapToFormation(fallback, starters);
  const seated = new Set(slots.map((slot) => slot.playerId));
  const bench = initial.bench.filter((id) => offered.has(id) && !seated.has(id));
  return { formationId: fallback.id, slots, bench: [...bench, ...unplaced.filter((id) => !bench.includes(id))] };
}

/** Where every candidate stands: the pitch (in slot order is not promised), the bench, and «No viene» in squad order. */
export function listsOf(board: LineupBoard, candidates: readonly BoardCandidate[]): { pitch: PlayerId[]; bench: PlayerId[]; out: PlayerId[] } {
  const pitch = board.slots.map((slot) => slot.playerId);
  const placed = new Set([...pitch, ...board.bench]);
  return { pitch, bench: [...board.bench], out: candidates.filter((candidate) => !placed.has(candidate.id)).map((candidate) => candidate.id) };
}

const slotOf = (board: LineupBoard, playerId: PlayerId): LineupSlot | undefined => board.slots.find((slot) => slot.playerId === playerId);

const withoutPlayer = (board: LineupBoard, playerId: PlayerId): LineupBoard => ({
  ...board,
  slots: board.slots.filter((slot) => slot.playerId !== playerId),
  bench: board.bench.filter((id) => id !== playerId),
});

/** Two pitch players trade slots. */
export function swapSlots(board: LineupBoard, first: PlayerId, second: PlayerId): LineupBoard {
  const a = slotOf(board, first);
  const b = slotOf(board, second);
  if (!a || !b) return board;
  return {
    ...board,
    slots: board.slots.map((slot) => {
      if (slot.slotId === a.slotId) return { slotId: a.slotId, playerId: second };
      if (slot.slotId === b.slotId) return { slotId: b.slotId, playerId: first };
      return slot;
    }),
  };
}

/** A bench player takes the slot of a pitch player, who takes the bench place. */
export function exchange(board: LineupBoard, out: PlayerId, incoming: PlayerId): LineupBoard {
  const seat = slotOf(board, out);
  if (!seat || !board.bench.includes(incoming)) return board;
  return {
    ...board,
    slots: board.slots.map((slot) => (slot.slotId === seat.slotId ? { slotId: slot.slotId, playerId: incoming } : slot)),
    bench: board.bench.map((id) => (id === incoming ? out : id)),
  };
}

/** A player from any list stands in a free slot of the board's formation; an occupied or unknown slot changes nothing. */
export function moveToSlot(board: LineupBoard, playerId: PlayerId, slotId: SlotId): LineupBoard {
  const known = FORMATIONS.find((formation) => formation.id === board.formationId)?.slots.some((slot) => slot.id === slotId);
  if (!known || board.slots.some((slot) => slot.slotId === slotId)) return board;
  const rest = withoutPlayer(board, playerId);
  return { ...rest, slots: [...rest.slots, { slotId, playerId }] };
}

/** A «No viene» player takes the slot of a pitch player, who goes to the end of the bench. Anyone else changes nothing. */
export function callUpOver(board: LineupBoard, playerId: PlayerId, occupantId: PlayerId): LineupBoard {
  const seat = slotOf(board, occupantId);
  const absent = !slotOf(board, playerId) && !board.bench.includes(playerId);
  if (!seat || !absent || playerId === occupantId) return board;
  return {
    ...board,
    slots: board.slots.map((slot) => (slot.slotId === seat.slotId ? { slotId: slot.slotId, playerId } : slot)),
    bench: [...board.bench, occupantId],
  };
}

/** To the end of the bench: from the pitch (the slot is freed) or from «No viene» (called up). Already benched: no-op. */
export function toBench(board: LineupBoard, playerId: PlayerId): LineupBoard {
  if (board.bench.includes(playerId)) return board;
  const rest = withoutPlayer(board, playerId);
  return { ...rest, bench: [...rest.bench, playerId] };
}

/** To «No viene»: off the pitch and off the bench. */
export function toAbsent(board: LineupBoard, playerId: PlayerId): LineupBoard {
  const rest = withoutPlayer(board, playerId);
  return rest.slots.length === board.slots.length && rest.bench.length === board.bench.length ? board : rest;
}

/** Applies a pitch-selection draft at once: swap, substitution and move; a single selection changes nothing. */
export function applyDraft(board: LineupBoard, draft: PitchSelection): LineupBoard {
  switch (draft.kind) {
    case "swap":
      return swapSlots(board, draft.first, draft.second);
    case "substitution":
      return exchange(board, draft.out, draft.in);
    case "move":
      return moveToSlot(board, draft.pick.playerId, draft.slotId);
    default:
      return board;
  }
}

/** A new formation of the same size: everybody on the pitch keeps a slot (role hint = the slot they left). */
export function changeFormation(board: LineupBoard, next: Formation, previous: Formation): LineupBoard {
  const order = new Map(previous.slots.map((slot, index) => [slot.id, index]));
  const role = new Map(previous.slots.map((slot) => [slot.id, slot.role]));
  const players = [...board.slots]
    .sort((a, b) => (order.get(a.slotId) ?? 0) - (order.get(b.slotId) ?? 0))
    .map((slot) => ({ playerId: slot.playerId, role: role.get(slot.slotId) ?? null }));
  return { ...board, formationId: next.id, slots: remapToFormation(next, players).slots };
}

/**
 * The only place that orders the event: starters and bench in squad order, slots in formation slot order. A board
 * rebuilt in any order gives the same body, so a retry resends the same event id.
 */
export function toLineupBody(board: LineupBoard, candidates: readonly BoardCandidate[], formation: Formation): LineupBody {
  const seated = new Set(board.slots.map((slot) => slot.playerId));
  const benched = new Set(board.bench);
  const order = new Map(formation.slots.map((slot, index) => [slot.id, index]));
  return {
    starters: candidates.filter((candidate) => seated.has(candidate.id)).map((candidate) => candidate.id),
    bench: candidates.filter((candidate) => benched.has(candidate.id)).map((candidate) => candidate.id),
    formationId: board.formationId,
    slots: board.slots.map((slot) => ({ slotId: slot.slotId, playerId: slot.playerId })).sort((a, b) => (order.get(a.slotId) ?? 0) - (order.get(b.slotId) ?? 0)),
  };
}

/** Key of the retry memo: the same placement gives the same key, any other starters, bench, formation or slot a new one. */
export const lineupKey = (board: LineupBoard, candidates: readonly BoardCandidate[], formation: Formation): string =>
  JSON.stringify(toLineupBody(board, candidates, formation));
