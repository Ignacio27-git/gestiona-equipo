import { describe, expect, test } from "vitest";

import {
  activeBar,
  anchorOf,
  IDLE,
  pitchSelection,
  selectionView,
  type FreeSlot,
  type Pick,
  type PitchSelection,
  type PitchSelectionAction,
  type Target,
} from "./pitch-selection";

const pitch = (playerId: string): Pick => ({ place: "pitch", playerId });
const bench = (playerId: string): Pick => ({ place: "bench", playerId });
const slot = (slotId: string): FreeSlot => ({ place: "slot", slotId });
const tap = (pick: Target): PitchSelectionAction => ({ type: "tap", pick });
const drop = (from: Pick, onto: Target): PitchSelectionAction => ({ type: "drop", from, onto });
const run = (state: PitchSelection, ...actions: PitchSelectionAction[]) => actions.reduce(pitchSelection, state);

const ids = (...values: string[]): ReadonlySet<string> => new Set(values);

describe("tap from idle and a single selection", () => {
  test("idle + tap on a pitch player selects it, with no draft (S4.1)", () => {
    expect(run(IDLE, tap(pitch("a")))).toEqual({ kind: "one", pick: pitch("a") });
  });

  test("idle + tap on a bench player selects it", () => {
    expect(run(IDLE, tap(bench("z")))).toEqual({ kind: "one", pick: bench("z") });
  });

  test("tapping the selected player again deselects it (S4.4)", () => {
    expect(run(IDLE, tap(pitch("a")), tap(pitch("a")))).toEqual(IDLE);
    expect(run(IDLE, tap(bench("z")), tap(bench("z")))).toEqual(IDLE);
  });

  test("a single pitch selection plus another pitch player becomes a swap, in tap order (S4.2)", () => {
    expect(run(IDLE, tap(pitch("a")), tap(pitch("b")))).toEqual({ kind: "swap", first: "a", second: "b" });
    expect(run(IDLE, tap(pitch("b")), tap(pitch("a")))).toEqual({ kind: "swap", first: "b", second: "a" });
  });

  test("a single pitch selection plus a bench player becomes a substitution (S4.3)", () => {
    expect(run(IDLE, tap(pitch("a")), tap(bench("z")))).toEqual({ kind: "substitution", out: "a", in: "z" });
  });

  test("a single bench selection plus a pitch player becomes a substitution", () => {
    expect(run(IDLE, tap(bench("z")), tap(pitch("a")))).toEqual({ kind: "substitution", out: "a", in: "z" });
  });

  test("a single bench selection plus another bench player replaces the selection", () => {
    expect(run(IDLE, tap(bench("z")), tap(bench("y")))).toEqual({ kind: "one", pick: bench("y") });
  });
});

describe("tap on a swap draft", () => {
  const swap = run(IDLE, tap(pitch("a")), tap(pitch("b")));

  test("tapping a member keeps the other one selected", () => {
    expect(run(swap, tap(pitch("a")))).toEqual({ kind: "one", pick: pitch("b") });
    expect(run(swap, tap(pitch("b")))).toEqual({ kind: "one", pick: pitch("a") });
  });

  test("tapping a third pitch player restarts the selection at it, never swap(first, third) (S4.8)", () => {
    expect(run(swap, tap(pitch("c")))).toEqual({ kind: "one", pick: pitch("c") });
  });

  test("tapping a bench player turns the swap into a substitution: the last tapped goes out", () => {
    expect(run(swap, tap(bench("z")))).toEqual({ kind: "substitution", out: "b", in: "z" });
  });
});

describe("tap on a substitution draft keeps the per-side toggle (the 1.8 re-pick of the outgoing side is gone)", () => {
  const substitution = run(IDLE, tap(pitch("a")), tap(bench("z")));

  test("tapping the outgoing player unselects that side and keeps the incoming one", () => {
    expect(run(substitution, tap(pitch("a")))).toEqual({ kind: "one", pick: bench("z") });
  });

  test("tapping the incoming player unselects that side and keeps the outgoing one", () => {
    expect(run(substitution, tap(bench("z")))).toEqual({ kind: "one", pick: pitch("a") });
  });

  test("tapping another pitch player never rewrites the outgoing side: the two pitch players become a swap selection (S34)", () => {
    expect(run(substitution, tap(pitch("b")))).toEqual({ kind: "swap", first: "a", second: "b" });
  });

  test("tapping another bench player replaces the incoming side", () => {
    expect(run(substitution, tap(bench("y")))).toEqual({ kind: "substitution", out: "a", in: "y" });
  });
});

describe("drop", () => {
  test("pitch onto a different pitch player opens a swap (S5.1)", () => {
    expect(run(IDLE, drop(pitch("a"), pitch("b")))).toEqual({ kind: "swap", first: "a", second: "b" });
  });

  test("a drop replaces whatever was selected before", () => {
    expect(run(run(IDLE, tap(pitch("c"))), drop(pitch("a"), pitch("b")))).toEqual({
      kind: "swap",
      first: "a",
      second: "b",
    });
  });

  test("pitch onto bench, and bench onto pitch, open a substitution", () => {
    expect(run(IDLE, drop(pitch("a"), bench("z")))).toEqual({ kind: "substitution", out: "a", in: "z" });
    expect(run(IDLE, drop(bench("z"), pitch("a")))).toEqual({ kind: "substitution", out: "a", in: "z" });
  });

  test("a drop on itself or between two bench players changes nothing (S5.2)", () => {
    const one = run(IDLE, tap(pitch("c")));
    expect(run(one, drop(pitch("a"), pitch("a")))).toBe(one);
    expect(run(one, drop(bench("y"), bench("z")))).toBe(one);
  });
});

describe("cancel", () => {
  test.each([
    ["one", run(IDLE, tap(pitch("a")))],
    ["swap", run(IDLE, tap(pitch("a")), tap(pitch("b")))],
    ["substitution", run(IDLE, tap(pitch("a")), tap(bench("z")))],
  ])("clears a %s draft (S4.7)", (_kind, state) => {
    expect(run(state, { type: "cancel" })).toEqual(IDLE);
  });
});

describe("sync with the field", () => {
  const sync = (pitchIds: string[], benchIds: string[]): PitchSelectionAction => ({
    type: "sync",
    pitch: ids(...pitchIds),
    bench: ids(...benchIds),
  });

  test("keeps a draft whose players are still where they were", () => {
    const swap = run(IDLE, tap(pitch("a")), tap(pitch("b")));
    expect(run(swap, sync(["a", "b", "c"], ["z"]))).toBe(swap);
    const substitution = run(IDLE, tap(pitch("a")), tap(bench("z")));
    expect(run(substitution, sync(["a"], ["z"]))).toBe(substitution);
  });

  test("drops a single selection whose player left its side (S4.6)", () => {
    expect(run(run(IDLE, tap(pitch("a"))), sync(["b"], ["a"]))).toEqual(IDLE);
    expect(run(run(IDLE, tap(bench("z"))), sync(["z"], []))).toEqual(IDLE);
  });

  test("downgrades a swap to a single selection of the player still on the pitch", () => {
    const swap = run(IDLE, tap(pitch("a")), tap(pitch("b")));
    expect(run(swap, sync(["b"], ["a"]))).toEqual({ kind: "one", pick: pitch("b") });
    expect(run(swap, sync(["a"], ["b"]))).toEqual({ kind: "one", pick: pitch("a") });
  });

  test("drops a swap when neither player is on the pitch", () => {
    const swap = run(IDLE, tap(pitch("a")), tap(pitch("b")));
    expect(run(swap, sync(["c"], ["a", "b"]))).toEqual(IDLE);
  });

  test("downgrades a substitution to the side that is still valid", () => {
    const substitution = run(IDLE, tap(pitch("a")), tap(bench("z")));
    expect(run(substitution, sync(["a"], []))).toEqual({ kind: "one", pick: pitch("a") });
    expect(run(substitution, sync([], ["z"]))).toEqual({ kind: "one", pick: bench("z") });
    expect(run(substitution, sync([], []))).toEqual(IDLE);
  });

  test("idle stays the same object", () => {
    expect(run(IDLE, sync(["a"], ["z"]))).toBe(IDLE);
  });
});

describe("selectionView", () => {
  const pitchIds = ids("a", "b", "c");

  test("idle selects nothing and offers no candidates", () => {
    expect(selectionView(IDLE, pitchIds)).toEqual({ selected: ids(), candidates: ids() });
  });

  test("a single pitch selection marks the other pitch players as candidates", () => {
    const view = selectionView(run(IDLE, tap(pitch("a"))), pitchIds);
    expect(view.selected).toEqual(ids("a"));
    expect(view.candidates).toEqual(ids("b", "c"));
  });

  test("a single bench selection has no swap candidates", () => {
    const view = selectionView(run(IDLE, tap(bench("z"))), pitchIds);
    expect(view.selected).toEqual(ids("z"));
    expect(view.candidates).toEqual(ids());
  });

  test("a swap selects both members and stops the pulse", () => {
    const view = selectionView(run(IDLE, tap(pitch("a")), tap(pitch("b"))), pitchIds);
    expect(view.selected).toEqual(ids("a", "b"));
    expect(view.candidates).toEqual(ids());
  });

  test("a substitution selects both sides and stops the pulse", () => {
    const view = selectionView(run(IDLE, tap(pitch("a")), tap(bench("z"))), pitchIds);
    expect(view.selected).toEqual(ids("a", "z"));
    expect(view.candidates).toEqual(ids());
  });
});

describe("activeBar", () => {
  test("a swap shows only the swap bar", () => {
    expect(activeBar(run(IDLE, tap(pitch("a")), tap(pitch("b"))))).toBe("swap");
  });

  test("a substitution shows only the substitution bar", () => {
    expect(activeBar(run(IDLE, tap(pitch("a")), tap(bench("z"))))).toBe("substitution");
  });

  test("idle and a single selection show no bar (S4.5)", () => {
    expect(activeBar(IDLE)).toBeNull();
    expect(activeBar(run(IDLE, tap(pitch("a"))))).toBeNull();
    expect(activeBar(run(IDLE, tap(bench("z"))))).toBeNull();
  });

  test("no sequence of taps ever leaves two bars: the kind is one value", () => {
    const sequence = [pitch("a"), pitch("b"), bench("z"), pitch("c"), bench("y"), pitch("a")];
    let state: PitchSelection = IDLE;
    const bars: (string | null)[] = [];
    for (const pick of sequence) {
      state = pitchSelection(state, tap(pick));
      bars.push(activeBar(state));
    }
    expect(bars).toEqual([null, "swap", "substitution", "swap", "substitution", "swap"]);
  });
});

describe("anchorOf", () => {
  test("idle has no magnet to return the focus to", () => {
    expect(anchorOf(IDLE)).toBeNull();
  });

  test("a single selection returns to the selected player", () => {
    expect(anchorOf(run(IDLE, tap(pitch("a"))))).toBe("a");
    expect(anchorOf(run(IDLE, tap(bench("z"))))).toBe("z");
  });

  test("a swap returns to the first player and a substitution to the one leaving the pitch", () => {
    expect(anchorOf(run(IDLE, tap(pitch("a")), tap(pitch("b"))))).toBe("a");
    expect(anchorOf(run(IDLE, tap(bench("z")), tap(pitch("a"))))).toBe("a");
  });
});

describe("free slot as a destination (S21-S25)", () => {
  test("a selected pitch player plus a free slot becomes a move (S21)", () => {
    expect(run(IDLE, tap(pitch("a")), tap(slot("fwd-1")))).toEqual({ kind: "move", pick: pitch("a"), slotId: "fwd-1" });
  });

  test("a selected bench player plus a free slot becomes a move (S22)", () => {
    expect(run(IDLE, tap(bench("z")), tap(slot("mid-2")))).toEqual({ kind: "move", pick: bench("z"), slotId: "mid-2" });
  });

  test("dropping a bench magnet on a free slot is the same move (S23)", () => {
    expect(run(IDLE, drop(bench("z"), slot("mid-2")))).toEqual({ kind: "move", pick: bench("z"), slotId: "mid-2" });
    expect(run(IDLE, drop(pitch("a"), slot("fwd-1")))).toEqual({ kind: "move", pick: pitch("a"), slotId: "fwd-1" });
  });

  test("tapping a free slot with no selection does nothing (S24)", () => {
    expect(run(IDLE, tap(slot("fwd-1")))).toBe(IDLE);
  });

  test("a free slot does not change a swap or a substitution draft", () => {
    const swap = run(IDLE, tap(pitch("a")), tap(pitch("b")));
    expect(run(swap, tap(slot("fwd-1")))).toBe(swap);
    const substitution = run(IDLE, tap(pitch("a")), tap(bench("z")));
    expect(run(substitution, tap(slot("fwd-1")))).toBe(substitution);
  });

  test("an occupied slot target still swaps as before (S25)", () => {
    expect(run(IDLE, tap(pitch("a")), tap(pitch("b")))).toEqual({ kind: "swap", first: "a", second: "b" });
    expect(run(IDLE, drop(pitch("a"), pitch("b")))).toEqual({ kind: "swap", first: "a", second: "b" });
  });

  test("a move draft shows the mover as selected, no candidates, no bar, and returns focus to the mover", () => {
    const move = run(IDLE, tap(bench("z")), tap(slot("mid-2")));
    expect(selectionView(move, ids("a", "b"))).toEqual({ selected: ids("z"), candidates: ids() });
    expect(activeBar(move)).toBeNull();
    expect(anchorOf(move)).toBe("z");
  });

  test("tapping another free slot retargets the move; tapping the mover cancels it; another player replaces it", () => {
    const move = run(IDLE, tap(pitch("a")), tap(slot("fwd-1")));
    expect(run(move, tap(slot("mid-2")))).toEqual({ kind: "move", pick: pitch("a"), slotId: "mid-2" });
    expect(run(move, tap(pitch("a")))).toEqual(IDLE);
    expect(run(move, tap(pitch("b")))).toEqual({ kind: "swap", first: "a", second: "b" });
    expect(run(move, tap(bench("z")))).toEqual({ kind: "substitution", out: "a", in: "z" });
  });

  describe("sync keeps a move only while the mover and the slot are still there", () => {
    const move = run(IDLE, tap(bench("z")), tap(slot("mid-2")));
    const sync = (pitchIds: string[], benchIds: string[], free?: string[]): PitchSelectionAction => ({
      type: "sync",
      pitch: ids(...pitchIds),
      bench: ids(...benchIds),
      ...(free ? { free: ids(...free) } : {}),
    });

    test("kept when the mover is on its side and the slot is free (or no slot info is given)", () => {
      expect(run(move, sync(["a"], ["z"], ["mid-2"]))).toBe(move);
      expect(run(move, sync(["a"], ["z"]))).toBe(move);
    });

    test("downgraded to the mover alone when the slot got taken", () => {
      expect(run(move, sync(["a"], ["z"], ["fwd-1"]))).toEqual({ kind: "one", pick: bench("z") });
    });

    test("dropped when the mover left its side", () => {
      expect(run(move, sync(["a", "z"], [], ["mid-2"]))).toEqual(IDLE);
    });
  });
});
