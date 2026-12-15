import type { PlayerId } from "@/domain/player";

type Place = "pitch" | "bench";

export interface Pick {
  readonly place: Place;
  readonly playerId: PlayerId;
}

/**
 * What the coach has chosen on the pitch so far. One pitch player is a lift with no bar; two pitch players are a
 * swap; a pitch and a bench player are a substitution. Exactly one kind at a time, so two bars cannot coexist.
 */
export type PitchSelection =
  | { readonly kind: "idle" }
  | { readonly kind: "one"; readonly pick: Pick }
  | { readonly kind: "swap"; readonly first: PlayerId; readonly second: PlayerId }
  | { readonly kind: "substitution"; readonly out: PlayerId; readonly in: PlayerId };

export type PitchSelectionAction =
  | { readonly type: "tap"; readonly pick: Pick }
  /** Pointer drag: the same drafts as the taps, in one gesture. */
  | { readonly type: "drop"; readonly from: Pick; readonly onto: Pick }
  | { readonly type: "cancel" }
  /** The field changed under the draft: drop or downgrade whatever is no longer where it was. */
  | { readonly type: "sync"; readonly pitch: ReadonlySet<PlayerId>; readonly bench: ReadonlySet<PlayerId> };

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

function tapOne(current: Pick, tapped: Pick): PitchSelection {
  if (tapped.playerId === current.playerId) return IDLE;
  return pair(current, tapped) ?? one(tapped);
}

function tapSwap(state: { first: PlayerId; second: PlayerId }, tapped: Pick): PitchSelection {
  if (tapped.place === "bench") return substitution(state.second, tapped.playerId);
  if (tapped.playerId === state.first) return one({ place: "pitch", playerId: state.second });
  if (tapped.playerId === state.second) return one({ place: "pitch", playerId: state.first });
  return one(tapped);
}

function tapSubstitution(state: { out: PlayerId; in: PlayerId }, tapped: Pick): PitchSelection {
  if (tapped.place === "pitch") {
    return tapped.playerId === state.out ? one({ place: "bench", playerId: state.in }) : substitution(tapped.playerId, state.in);
  }
  return tapped.playerId === state.in ? one({ place: "pitch", playerId: state.out }) : substitution(state.out, tapped.playerId);
}

function tap(state: PitchSelection, tapped: Pick): PitchSelection {
  switch (state.kind) {
    case "idle":
      return one(tapped);
    case "one":
      return tapOne(state.pick, tapped);
    case "swap":
      return tapSwap(state, tapped);
    case "substitution":
      return tapSubstitution(state, tapped);
  }
}

/** Keeps a draft only as far as its players are still on their side: a half-valid draft shrinks to a single selection. */
function sync(state: PitchSelection, pitch: ReadonlySet<PlayerId>, bench: ReadonlySet<PlayerId>): PitchSelection {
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
      return pair(action.from, action.onto) ?? state;
    case "cancel":
      return IDLE;
    case "sync":
      return sync(state, action.pitch, action.bench);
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
    case "swap":
      return { selected: new Set([state.first, state.second]), candidates: EMPTY };
    case "substitution":
      return { selected: new Set([state.out, state.in]), candidates: EMPTY };
  }
}

/** The only confirm bar to show: a single selection has none, and a swap and a substitution never coexist. */
export function activeBar(state: PitchSelection): "swap" | "substitution" | null {
  return state.kind === "swap" || state.kind === "substitution" ? state.kind : null;
}

/** The magnet that should get the focus back when the draft is cancelled: the first one the coach chose. */
export function anchorOf(state: PitchSelection): PlayerId | null {
  switch (state.kind) {
    case "idle":
      return null;
    case "one":
      return state.pick.playerId;
    case "swap":
      return state.first;
    case "substitution":
      return state.out;
  }
}
