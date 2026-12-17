import type { SlotId } from "@/domain/formation";
import type { PlayerId } from "@/domain/player";

type Place = "pitch" | "bench";

export interface Pick {
  readonly place: Place;
  readonly playerId: PlayerId;
}

/** An empty slot of the pitch as a destination (never a source: there is nobody to lift). */
export interface FreeSlot {
  readonly place: "slot";
  readonly slotId: SlotId;
}

/** Where a pick can land: another player or a free slot. */
export type Target = Pick | FreeSlot;

const isSlot = (target: Target): target is FreeSlot => target.place === "slot";

/**
 * What the coach has chosen on the pitch so far. One pitch player is a lift with no bar; two pitch players are a
 * swap; a pitch and a bench player are a substitution; a pitch or bench player and a free slot are a move (no
 * bar: the lineup editor applies it at once). Exactly one kind at a time, so two bars cannot coexist.
 */
export type PitchSelection =
  | { readonly kind: "idle" }
  | { readonly kind: "one"; readonly pick: Pick }
  | { readonly kind: "swap"; readonly first: PlayerId; readonly second: PlayerId }
  | { readonly kind: "substitution"; readonly out: PlayerId; readonly in: PlayerId }
  | { readonly kind: "move"; readonly pick: Pick; readonly slotId: SlotId };

export type PitchSelectionAction =
  | { readonly type: "tap"; readonly pick: Target }
  /** Pointer drag: the same drafts as the taps, in one gesture. */
  | { readonly type: "drop"; readonly from: Pick; readonly onto: Target }
  | { readonly type: "cancel" }
  /** The field changed under the draft: drop or downgrade whatever is no longer where it was. */
  | {
      readonly type: "sync";
      readonly pitch: ReadonlySet<PlayerId>;
      readonly bench: ReadonlySet<PlayerId>;
      /** The free slots now; when given, a move to a slot that got taken is downgraded. */
      readonly free?: ReadonlySet<SlotId>;
    };

export const IDLE: PitchSelection = { kind: "idle" };

const one = (pick: Pick): PitchSelection => ({ kind: "one", pick });
const substitution = (out: PlayerId, incoming: PlayerId): PitchSelection => ({ kind: "substitution", out, in: incoming });

/** Two picks to a draft: swap on the pitch, substitution across it, nothing for the same player or two bench players. */
function pair(first: Pick, second: Pick): PitchSelection | null {
  if (first.playerId === second.playerId) return null;
  if (first.place === "pitch" && second.place === "pitch") return { kind: "swap", first: first.playerId, second: second.playerId };
  if (first.place === "pitch" && second.place === "bench") return substitution(first.playerId, second.playerId);
  if (first.place === "bench" && second.place === "pitch") return substitution(second.playerId, first.playerId);
  return null;
}

/** A pick and a target: a free slot is a move, another player is a pair. */
function meet(first: Pick, second: Target): PitchSelection | null {
  return isSlot(second) ? { kind: "move", pick: first, slotId: second.slotId } : pair(first, second);
}

function tapOne(current: Pick, tapped: Target): PitchSelection {
  if (isSlot(tapped)) return meet(current, tapped) ?? one(current);
  if (tapped.playerId === current.playerId) return IDLE;
  return pair(current, tapped) ?? one(tapped);
}

function tapMove(state: { pick: Pick; slotId: SlotId }, tapped: Target): PitchSelection {
  if (isSlot(tapped)) return meet(state.pick, tapped) ?? one(state.pick);
  return tapOne(state.pick, tapped);
}

function tapSwap(state: { first: PlayerId; second: PlayerId }, tapped: Pick): PitchSelection {
  if (tapped.place === "bench") return substitution(state.second, tapped.playerId);
  if (tapped.playerId === state.first) return one({ place: "pitch", playerId: state.second });
  if (tapped.playerId === state.second) return one({ place: "pitch", playerId: state.first });
  return one(tapped);
}

function tapSubstitution(state: { out: PlayerId; in: PlayerId }, tapped: Pick): PitchSelection {
  if (tapped.place === "pitch") {
    // A second pitch player never rewrites who goes out (the 1.8 re-pick): the two pitch players are a swap selection.
    return tapped.playerId === state.out
      ? one({ place: "bench", playerId: state.in })
      : { kind: "swap", first: state.out, second: tapped.playerId };
  }
  return tapped.playerId === state.in ? one({ place: "pitch", playerId: state.out }) : substitution(state.out, tapped.playerId);
}

function tap(state: PitchSelection, tapped: Target): PitchSelection {
  // A free slot is only a destination: with nothing lifted, or a draft already formed, it changes nothing.
  if (isSlot(tapped)) {
    switch (state.kind) {
      case "one":
        return tapOne(state.pick, tapped);
      case "move":
        return tapMove(state, tapped);
      default:
        return state;
    }
  }
  switch (state.kind) {
    case "idle":
      return one(tapped);
    case "one":
      return tapOne(state.pick, tapped);
    case "swap":
      return tapSwap(state, tapped);
    case "substitution":
      return tapSubstitution(state, tapped);
    case "move":
      return tapMove(state, tapped);
  }
}

/** Keeps a draft only as far as its players are still on their side: a half-valid draft shrinks to a single selection. */
function sync(
  state: PitchSelection,
  pitch: ReadonlySet<PlayerId>,
  bench: ReadonlySet<PlayerId>,
  free: ReadonlySet<SlotId> | undefined,
): PitchSelection {
  switch (state.kind) {
    case "idle":
      return state;
    case "one": {
      const present = state.pick.place === "pitch" ? pitch : bench;
      return present.has(state.pick.playerId) ? state : IDLE;
    }
    case "swap": {
      const first = pitch.has(state.first);
      const second = pitch.has(state.second);
      if (first && second) return state;
      if (first) return one({ place: "pitch", playerId: state.first });
      if (second) return one({ place: "pitch", playerId: state.second });
      return IDLE;
    }
    case "move": {
      const present = state.pick.place === "pitch" ? pitch : bench;
      if (!present.has(state.pick.playerId)) return IDLE;
      return free === undefined || free.has(state.slotId) ? state : one(state.pick);
    }
    case "substitution": {
      const out = pitch.has(state.out);
      const incoming = bench.has(state.in);
      if (out && incoming) return state;
      if (out) return one({ place: "pitch", playerId: state.out });
      if (incoming) return one({ place: "bench", playerId: state.in });
      return IDLE;
    }
  }
}

/** Pure reducer of the pitch selection: tap-tap and drag reach the same drafts. The 1.8 `{out, in}` reducer is untouched. */
export function pitchSelection(state: PitchSelection, action: PitchSelectionAction): PitchSelection {
  switch (action.type) {
    case "tap":
      return tap(state, action.pick);
    case "drop":
      return meet(action.from, action.onto) ?? state;
    case "cancel":
      return IDLE;
    case "sync":
      return sync(state, action.pitch, action.bench, action.free);
  }
}

const EMPTY: ReadonlySet<PlayerId> = new Set();

/** What the pitch shows: the selected magnets (lifted) and, for one lifted pitch player, the others that can swap with it (pulse). */
export function selectionView(
  state: PitchSelection,
  pitch: ReadonlySet<PlayerId>,
): { selected: ReadonlySet<PlayerId>; candidates: ReadonlySet<PlayerId> } {
  switch (state.kind) {
    case "idle":
      return { selected: EMPTY, candidates: EMPTY };
    case "one":
      return {
        selected: new Set([state.pick.playerId]),
        candidates: state.pick.place === "pitch" ? new Set([...pitch].filter((id) => id !== state.pick.playerId)) : EMPTY,
      };
    case "move":
      return { selected: new Set([state.pick.playerId]), candidates: EMPTY };
    case "swap":
      return { selected: new Set([state.first, state.second]), candidates: EMPTY };
    case "substitution":
      return { selected: new Set([state.out, state.in]), candidates: EMPTY };
  }
}

/** The only confirm bar to show: a single selection and a move have none, and a swap and a substitution never coexist. */
export function activeBar(state: PitchSelection): "swap" | "substitution" | null {
  return state.kind === "swap" || state.kind === "substitution" ? state.kind : null;
}

/** The magnet that should get the focus back when the draft is cancelled: the first one the coach chose. */
export function anchorOf(state: PitchSelection): PlayerId | null {
  switch (state.kind) {
    case "idle":
      return null;
    case "one":
    case "move":
      return state.pick.playerId;
    case "swap":
      return state.first;
    case "substitution":
      return state.out;
  }
}
