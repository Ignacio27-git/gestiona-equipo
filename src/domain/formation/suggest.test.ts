import { describe, expect, it } from "vitest";
import { FORMATIONS } from "./catalog";
import { suggestedSlots } from "./suggest";

const f7 = FORMATIONS.find((f) => f.id === "f7-3-2-1")!;
const ids = (slots: readonly { id: string }[]) => slots.map((s) => s.id);

describe("suggestedSlots", () => {
  it("returns only the free slots of the position when one is free", () => {
    expect(ids(suggestedSlots(f7, "DEF", ["def-1"]))).toEqual(["def-2", "def-3"]);
    expect(ids(suggestedSlots(f7, "DEF"))).toEqual(["def-1", "def-2", "def-3"]);
  });

  it("returns all free slots when every slot of the position is occupied", () => {
    expect(ids(suggestedSlots(f7, "MID", ["mid-1", "mid-2"]))).toEqual([
      "gk",
      "def-1",
      "def-2",
      "def-3",
      "fwd-1",
    ]);
  });

  it("returns all free slots without a position", () => {
    expect(ids(suggestedSlots(f7))).toEqual(["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"]);
    expect(ids(suggestedSlots(f7, undefined, ["gk"]))).toEqual(["def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"]);
  });

  it("falls back to every other free slot when the goalkeeper slot is taken", () => {
    expect(ids(suggestedSlots(f7, "GK", ["gk"]))).toEqual(["def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"]);
    expect(ids(suggestedSlots(f7, "GK"))).toEqual(["gk"]);
  });

  it("ignores unknown occupied ids", () => {
    expect(ids(suggestedSlots(f7, "FWD", ["nope", "fwd-9"]))).toEqual(["fwd-1"]);
  });

  it("returns an empty list only when every slot is occupied", () => {
    const all = f7.slots.map((s) => s.id);
    expect(suggestedSlots(f7, "DEF", all)).toEqual([]);
    expect(suggestedSlots(f7, undefined, all)).toEqual([]);
    expect(suggestedSlots(f7, "DEF", all.slice(1)).map((s) => s.id)).toEqual(["gk"]);
  });

  it("does not mutate its inputs and is deterministic", () => {
    const occupied = ["def-1", "mid-1"];
    const before = structuredClone({ f7, occupied });
    const first = suggestedSlots(f7, "MID", occupied);
    expect(suggestedSlots(f7, "MID", occupied)).toEqual(first);
    expect({ f7, occupied }).toEqual(before);
    expect(ids(first)).toEqual(["mid-2"]);
  });
});
