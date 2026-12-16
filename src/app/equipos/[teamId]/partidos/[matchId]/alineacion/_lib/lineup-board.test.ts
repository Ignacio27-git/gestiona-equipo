import { describe, expect, test } from "vitest";

import {
  applyDraft,
  callUpOver,
  changeFormation,
  exchange,
  initialBoard,
  lineupKey,
  listsOf,
  moveToSlot,
  swapSlots,
  toAbsent,
  toBench,
  toLineupBody,
  type BoardCandidate,
  type LineupBoard,
} from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/_lib/lineup-board";
import { findFormation } from "@/application/team/presentation";

const N = 7;
const F321 = findFormation("f7-3-2-1", N)!;
const F231 = findFormation("f7-2-3-1", N)!;

/** Ten candidates in squad order: a keeper, three defenders, three midfielders, two forwards, one without position. */
const CANDIDATES: readonly BoardCandidate[] = [
  { id: "k", position: "GK" },
  { id: "d1", position: "DEF" },
  { id: "d2", position: "DEF" },
  { id: "d3", position: "DEF" },
  { id: "m1", position: "MID" },
  { id: "m2", position: "MID" },
  { id: "m3", position: "MID" },
  { id: "f1", position: "FWD" },
  { id: "f2", position: "FWD" },
  { id: "x" },
];

const board = (slots: Record<string, string>, bench: string[] = [], formationId = F321.id): LineupBoard => ({
  formationId,
  slots: Object.entries(slots).map(([slotId, playerId]) => ({ slotId, playerId })),
  bench,
});
const placed = (b: LineupBoard) => Object.fromEntries(b.slots.map((s) => [s.slotId, s.playerId]));

describe("initialBoard", () => {
  test("a new lineup: default formation, all slots empty, empty bench, everybody in «No viene» (S28)", () => {
    const b = initialBoard(N, CANDIDATES, null)!;
    expect(b).toEqual({ formationId: "f7-3-2-1", slots: [], bench: [] });
    expect(listsOf(b, CANDIDATES)).toEqual({ pitch: [], bench: [], out: CANDIDATES.map((c) => c.id) });
  });

  test("a stored pair with a known formation is used as is, dropping people no longer offered", () => {
    const b = initialBoard(N, CANDIDATES, {
      starters: ["k", "gone"],
      bench: ["m1", "gone2"],
      formationId: "f7-2-3-1",
      slots: [
        { slotId: "gk", playerId: "k" },
        { slotId: "def-1", playerId: "gone" },
      ],
    })!;
    expect(b).toEqual({ formationId: "f7-2-3-1", slots: [{ slotId: "gk", playerId: "k" }], bench: ["m1"] });
  });

  test("a legacy lineup is auto-placed by position in the default formation; bench as stored; nothing else placed (S29)", () => {
    const starters = ["x", "d2", "k", "f1", "m1", "d1", "m2"];
    const b = initialBoard(N, CANDIDATES, { starters, bench: ["d3"] })!;
    expect(b.formationId).toBe("f7-3-2-1");
    expect(placed(b)).toEqual({ gk: "k", "def-1": "d2", "def-2": "d1", "def-3": "x", "mid-1": "m1", "mid-2": "m2", "fwd-1": "f1" });
    expect(b.bench).toEqual(["d3"]);
    expect(listsOf(b, CANDIDATES).out).toEqual(["m3", "f2"]);
  });

  test("a legacy lineup with more starters than slots puts the extras on the bench after the stored bench (S29b)", () => {
    const starters = ["k", "d1", "d2", "d3", "m1", "m2", "m3", "f1", "f2"];
    const b = initialBoard(N, CANDIDATES, { starters, bench: ["x"] })!;
    expect(b.slots).toHaveLength(7);
    const onPitch = new Set(b.slots.map((s) => s.playerId));
    const extras = starters.filter((id) => !onPitch.has(id));
    expect(extras).toHaveLength(2);
    expect(b.bench).toEqual(["x", ...extras]);
  });

  test("a pair naming a formation that is not offered for N falls back to the legacy path", () => {
    const b = initialBoard(N, CANDIDATES, { starters: ["k", "d1"], bench: [], formationId: "f11-4-4-2", slots: [{ slotId: "gk", playerId: "k" }] })!;
    expect(b.formationId).toBe("f7-3-2-1");
    expect(placed(b)).toEqual({ gk: "k", "def-1": "d1" });
  });

  test("a format with no formations has no board", () => {
    expect(initialBoard(2, CANDIDATES, null)).toBeNull();
  });
});

describe("ops (immediate, immutable)", () => {
  const base = board({ gk: "k", "def-1": "d1", "mid-1": "m1" }, ["m2"]);
  const snapshot = JSON.stringify(base);

  test("swapSlots trades the two slots (S43)", () => {
    expect(placed(swapSlots(base, "d1", "m1"))).toEqual({ gk: "k", "def-1": "m1", "mid-1": "d1" });
    expect(JSON.stringify(base)).toBe(snapshot);
  });

  test("exchange puts the bench player in the slot and the pitch player on the bench", () => {
    const b = exchange(base, "d1", "m2");
    expect(placed(b)).toEqual({ gk: "k", "def-1": "m2", "mid-1": "m1" });
    expect(b.bench).toEqual(["d1"]);
  });

  test("moveToSlot from the pitch vacates the origin slot (S21)", () => {
    const b = moveToSlot(base, "d1", "fwd-1");
    expect(placed(b)).toEqual({ gk: "k", "fwd-1": "d1", "mid-1": "m1" });
    expect(b.bench).toEqual(["m2"]);
  });

  test("moveToSlot from the bench and from «No viene» adds a starter (S22, S42)", () => {
    expect(placed(moveToSlot(base, "m2", "fwd-1"))).toEqual({ gk: "k", "def-1": "d1", "mid-1": "m1", "fwd-1": "m2" });
    expect(moveToSlot(base, "m2", "fwd-1").bench).toEqual([]);
    const fromOut = moveToSlot(base, "x", "fwd-1");
    expect(placed(fromOut)["fwd-1"]).toBe("x");
    expect(fromOut.bench).toEqual(["m2"]);
  });

  test("moveToSlot onto an occupied slot, or into a slot of another formation, changes nothing", () => {
    expect(moveToSlot(base, "m2", "def-1")).toBe(base);
    expect(moveToSlot(base, "m2", "does-not-exist")).toBe(base);
  });

  test("callUpOver puts a «No viene» player in an occupied slot and sends the occupant to the bench (R-C1b)", () => {
    const b = callUpOver(base, "x", "d1");
    expect(placed(b)).toEqual({ gk: "k", "def-1": "x", "mid-1": "m1" });
    expect(b.bench).toEqual(["m2", "d1"]);
    expect(JSON.stringify(base)).toBe(snapshot);
    const second = callUpOver(base, "f1", "k");
    expect(placed(second).gk).toBe("f1");
    expect(second.bench).toEqual(["m2", "k"]);
  });

  test("callUpOver changes nothing when the occupant is not on the pitch or the player already is", () => {
    expect(callUpOver(base, "x", "m2")).toBe(base);
    expect(callUpOver(base, "x", "f2")).toBe(base);
    expect(callUpOver(base, "d1", "k")).toBe(base);
  });

  test("a full pitch has no free slot: the bench player can only swap (S32)", () => {
    const full = board(Object.fromEntries(F321.slots.map((s, i) => [s.id, CANDIDATES[i]!.id])), ["f2"]);
    for (const slot of F321.slots) expect(moveToSlot(full, "f2", slot.id)).toBe(full);
    const swapped = exchange(full, "k", "f2");
    expect(placed(swapped).gk).toBe("f2");
    expect(swapped.bench).toEqual(["k"]);
  });

  test("toBench from the pitch frees the slot (S39) and from «No viene» calls the player up (S41); on the bench it is a no-op", () => {
    const fromPitch = toBench(base, "d1");
    expect(placed(fromPitch)).toEqual({ gk: "k", "mid-1": "m1" });
    expect(fromPitch.bench).toEqual(["m2", "d1"]);
    expect(toBench(base, "x").bench).toEqual(["m2", "x"]);
    expect(toBench(base, "m2")).toBe(base);
  });

  test("toAbsent removes a player from the pitch or the bench (S40, S27)", () => {
    const fromPitch = toAbsent(base, "d1");
    expect(placed(fromPitch)).toEqual({ gk: "k", "mid-1": "m1" });
    expect(toAbsent(base, "m2").bench).toEqual([]);
    expect(toAbsent(base, "x")).toBe(base);
    expect(listsOf(toAbsent(base, "m2"), CANDIDATES).out).toContain("m2");
  });

  test("applyDraft maps the pitch-selection drafts to the ops, and leaves anything else alone", () => {
    expect(placed(applyDraft(base, { kind: "swap", first: "d1", second: "m1" }))).toEqual({ gk: "k", "def-1": "m1", "mid-1": "d1" });
    expect(applyDraft(base, { kind: "substitution", out: "d1", in: "m2" }).bench).toEqual(["d1"]);
    expect(placed(applyDraft(base, { kind: "move", pick: { place: "pitch", playerId: "d1" }, slotId: "fwd-1" }))).toEqual({ gk: "k", "fwd-1": "d1", "mid-1": "m1" });
    expect(applyDraft(base, { kind: "idle" })).toBe(base);
    expect(applyDraft(base, { kind: "one", pick: { place: "pitch", playerId: "d1" } })).toBe(base);
  });

  test("a player is always in exactly one list after any op sequence", () => {
    let b = initialBoard(N, CANDIDATES, null)!;
    b = moveToSlot(b, "k", "gk");
    b = moveToSlot(b, "d1", "def-1");
    b = toBench(b, "m1");
    b = exchange(b, "d1", "m1");
    b = toAbsent(b, "k");
    b = moveToSlot(b, "x", "gk");
    const lists = listsOf(b, CANDIDATES);
    const all = [...lists.pitch, ...lists.bench, ...lists.out].sort();
    expect(all).toEqual(CANDIDATES.map((c) => c.id).sort());
  });
});

describe("changeFormation (S31)", () => {
  test("remaps by role, keeps everybody placed and leaves the bench alone", () => {
    const b = board({ gk: "k", "def-1": "d1", "def-2": "d2", "def-3": "d3", "mid-1": "m1", "mid-2": "m2", "fwd-1": "f1" }, ["f2"]);
    const next = changeFormation(b, F231, F321);
    expect(next.formationId).toBe("f7-2-3-1");
    expect(placed(next)).toEqual({ gk: "k", "def-1": "d1", "def-2": "d2", "mid-1": "m1", "mid-2": "m2", "mid-3": "d3", "fwd-1": "f1" });
    expect(next.bench).toEqual(["f2"]);
  });

  test("with fewer players than slots everybody keeps a slot and the rest stay empty", () => {
    const next = changeFormation(board({ gk: "k", "mid-1": "m1" }), F231, F321);
    expect(placed(next)).toEqual({ gk: "k", "mid-1": "m1" });
  });

  test("the same formation again is the same placement (determinism)", () => {
    const b = board({ gk: "k", "def-1": "d1", "mid-1": "m1" });
    expect(placed(changeFormation(b, F321, F321))).toEqual(placed(b));
  });
});

describe("toLineupBody: the only place that orders (S30, S34, S35)", () => {
  test("starters and bench in squad order, slots in formation slot order, always the pair", () => {
    const b = board({ "fwd-1": "x", "def-1": "m1", gk: "k" }, ["f2", "d1"]);
    expect(toLineupBody(b, CANDIDATES, F321)).toEqual({
      starters: ["k", "m1", "x"],
      bench: ["d1", "f2"],
      formationId: "f7-3-2-1",
      slots: [
        { slotId: "gk", playerId: "k" },
        { slotId: "def-1", playerId: "m1" },
        { slotId: "fwd-1", playerId: "x" },
      ],
    });
  });

  test("an empty board still sends the pair, with empty lists", () => {
    expect(toLineupBody(board({}), CANDIDATES, F321)).toEqual({ starters: [], bench: [], formationId: "f7-3-2-1", slots: [] });
  });

  test("the retry key is stable for the same placement however the board was built, and changes with formation or placement", () => {
    const a = board({ gk: "k", "def-1": "d1" }, ["m1", "m2"]);
    const reordered: LineupBoard = { ...a, slots: [...a.slots].reverse(), bench: ["m2", "m1"] };
    expect(lineupKey(reordered, CANDIDATES, F321)).toBe(lineupKey(a, CANDIDATES, F321));
    expect(lineupKey({ ...a, formationId: F231.id }, CANDIDATES, F231)).not.toBe(lineupKey(a, CANDIDATES, F321));
    expect(lineupKey(swapSlots(a, "k", "d1"), CANDIDATES, F321)).not.toBe(lineupKey(a, CANDIDATES, F321));
  });
});
