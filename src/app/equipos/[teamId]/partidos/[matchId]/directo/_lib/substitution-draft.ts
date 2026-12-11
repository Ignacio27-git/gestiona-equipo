import type { PlayerId } from "@/domain/player";

/** The two players of a substitution being prepared: who goes out (on the field) and who comes in (bench). */
export interface DraftState {
  readonly out: PlayerId | null;
  readonly in: PlayerId | null;
}

type Place = "pitch" | "bench";
interface Pick {
  readonly place: Place;
  readonly playerId: PlayerId;
}

export type DraftAction =
  | { readonly type: "tap"; readonly place: Place; readonly playerId: PlayerId }
  /** Pointer drag: dropping a magnet on one of the other side only selects the pair; the confirm step still follows. */
  | { readonly type: "drop"; readonly from: Pick; readonly onto: Pick }
  | { readonly type: "cancel" }
  /** The field changed under the draft: forget a selection that is no longer where it was. */
  | { readonly type: "sync"; readonly pitch: ReadonlySet<PlayerId>; readonly bench: ReadonlySet<PlayerId> };

export const EMPTY_DRAFT: DraftState = { out: null, in: null };

export const draftReady = (state: DraftState): boolean => state.out !== null && state.in !== null;

function toggle(state: DraftState, place: Place, playerId: PlayerId): DraftState {
  if (place === "pitch") return { ...state, out: state.out === playerId ? null : playerId };
  return { ...state, in: state.in === playerId ? null : playerId };
}

/** Pure reducer of the substitution flow, shared by the two-tap path (accessible primary) and the drag path. */
export function substitutionDraft(state: DraftState, action: DraftAction): DraftState {
  switch (action.type) {
    case "tap":
      return toggle(state, action.place, action.playerId);
    case "drop": {
      if (action.from.place === action.onto.place) return state;
      const [pitch, bench] = action.from.place === "pitch" ? [action.from, action.onto] : [action.onto, action.from];
      return { out: pitch.playerId, in: bench.playerId };
    }
    case "cancel":
      return EMPTY_DRAFT;
    case "sync": {
      const out = state.out !== null && action.pitch.has(state.out) ? state.out : null;
      const incoming = state.in !== null && action.bench.has(state.in) ? state.in : null;
      return out === state.out && incoming === state.in ? state : { out, in: incoming };
    }
  }
}
