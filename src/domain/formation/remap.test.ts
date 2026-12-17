import { describe, expect, it } from "vitest";
import { findFormation, formationsFor } from "./catalog";
import type { Formation } from "./formation";
import { remapLayout, remapToFormation } from "./remap";

const target = (id: string): Formation => {
  const found = findFormation(id, 7);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};
const SLOT_OF = (result: ReturnType<typeof remapToFormation>) => Object.fromEntries(result.slots.map((s) => [s.playerId, s.slotId]));

describe("remapToFormation", () => {
  it("keeps the goalkeeper in the gk slot and same-role players in their role (S17)", () => {
    const result = remapToFormation(target("f7-2-3-1"), [
      { playerId: "k", role: "GK" },
      { playerId: "d1", role: "DEF" },
      { playerId: "d2", role: "DEF" },
      { playerId: "d3", role: "DEF" },
      { playerId: "m1", role: "MID" },
      { playerId: "m2", role: "MID" },
      { playerId: "f1", role: "FWD" },
    ]);
    const at = SLOT_OF(result);
    expect(at.k).toBe("gk");
    expect(at.d1).toBe("def-1");
    expect(at.d2).toBe("def-2");
    expect(at.m1).toBe("mid-1");
    expect(at.m2).toBe("mid-2");
    expect(at.f1).toBe("fwd-1");
    expect(at.d3).toBe("mid-3");
    expect(result.unplaced).toEqual([]);
  });

  it("fills an extra slot of a role from the remaining players by slot order (S18)", () => {
    const result = remapToFormation(target("f7-3-2-1"), [
      { playerId: "k", role: "GK" },
      { playerId: "d1", role: "DEF" },
      { playerId: "d2", role: "DEF" },
      { playerId: "x", role: "FWD" },
    ]);
    expect(result.slots).toEqual([
      { slotId: "gk", playerId: "k" },
      { slotId: "def-1", playerId: "d1" },
      { slotId: "def-2", playerId: "d2" },
      { slotId: "fwd-1", playerId: "x" },
    ]);
  });

  it("places every player of a full set in every formation of the same count (S19)", () => {
    const players = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"].map((playerId, i) => ({
      playerId,
      role: (["GK", "DEF", "DEF", "MID", "MID", "FWD", "FWD"] as const)[i] ?? null,
    }));
    for (const formation of formationsFor(7)) {
      const result = remapToFormation(formation, players);
      expect(result.slots).toHaveLength(7);
      expect(new Set(result.slots.map((s) => s.slotId)).size).toBe(7);
      expect(new Set(result.slots.map((s) => s.playerId))).toEqual(new Set(players.map((p) => p.playerId)));
      expect(result.unplaced).toEqual([]);
    }
  });

  it("returns the players beyond the slot count as unplaced, in input order (S19b)", () => {
    const players = ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map((playerId) => ({ playerId, role: null }));
    const result = remapToFormation(target("f7-3-2-1"), players);
    expect(result.slots.map((s) => s.playerId)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
    expect(result.unplaced).toEqual(["h", "i"]);
  });

  it("returns an empty result for no players (S20)", () => {
    expect(remapToFormation(target("f7-3-2-1"), [])).toEqual({ slots: [], unplaced: [] });
  });

  it("places fewer players than slots, is deterministic and does not mutate the input (S20b)", () => {
    const players = [
      { playerId: "a", role: "FWD" as const },
      { playerId: "b", role: null },
    ];
    const snapshot = JSON.parse(JSON.stringify(players));
    const first = remapToFormation(target("f7-3-2-1"), players);
    expect(first.slots).toEqual([
      { slotId: "gk", playerId: "b" },
      { slotId: "fwd-1", playerId: "a" },
    ]);
    expect(remapToFormation(target("f7-3-2-1"), players)).toEqual(first);
    expect(players).toEqual(snapshot);
  });

  it("sends the first player without a goalkeeper role to a free slot in slot order", () => {
    const result = remapToFormation(target("f7-3-2-1"), [{ playerId: "a", role: "MID" }]);
    expect(result.slots).toEqual([{ slotId: "mid-1", playerId: "a" }]);
  });
});

describe("remapLayout", () => {
  const F321 = target("f7-3-2-1");
  const F231 = target("f7-2-3-1");
  const full = [
    { slotId: "gk", playerId: "k" },
    { slotId: "def-1", playerId: "d1" },
    { slotId: "def-2", playerId: "d2" },
    { slotId: "def-3", playerId: "d3" },
    { slotId: "mid-1", playerId: "m1" },
    { slotId: "mid-2", playerId: "m2" },
    { slotId: "fwd-1", playerId: "f1" },
  ];

  it("uses the role of the slot each player leaves as the hint (S23)", () => {
    const result = remapLayout(F321, full, F231);
    const at = SLOT_OF(result);
    expect(at.k).toBe("gk");
    expect(at.d1).toBe("def-1");
    expect(at.d2).toBe("def-2");
    expect(at.m1).toBe("mid-1");
    expect(at.m2).toBe("mid-2");
    expect(at.f1).toBe("fwd-1");
    expect(at.d3).toBe("mid-3");
    expect(result.unplaced).toEqual([]);
  });

  it("processes players in the previous formation slot order, whatever the order of the entries", () => {
    const shuffled = [full[6], full[3], full[0], full[5], full[1], full[4], full[2]] as typeof full;
    expect(remapLayout(F321, shuffled, F231)).toEqual(remapLayout(F321, full, F231));
  });

  it("keeps everybody seated with fewer players than slots", () => {
    const result = remapLayout(F321, [{ slotId: "gk", playerId: "k" }, { slotId: "mid-1", playerId: "m1" }], F231);
    expect(result.slots).toEqual([
      { slotId: "gk", playerId: "k" },
      { slotId: "mid-1", playerId: "m1" },
    ]);
  });

  it("is total: an unknown previous slot gives no role hint and nothing throws", () => {
    const result = remapLayout(F321, [{ slotId: "ghost", playerId: "x" }], F231);
    expect(result.slots).toHaveLength(1);
    expect(result.unplaced).toEqual([]);
  });

  it("is deterministic and does not mutate its input", () => {
    const snapshot = JSON.parse(JSON.stringify(full));
    expect(remapLayout(F321, full, F231)).toEqual(remapLayout(F321, full, F231));
    expect(full).toEqual(snapshot);
  });

  it("the same formation again is the same placement", () => {
    expect(remapLayout(F321, full, F321).slots).toEqual(full);
  });

  it("equals remapToFormation fed with the slot role of every player (lineup-board.changeFormation parity)", () => {
    const players = full.map((entry) => ({
      playerId: entry.playerId,
      role: F321.slots.find((slot) => slot.id === entry.slotId)?.role ?? null,
    }));
    expect(remapLayout(F321, full, F231)).toEqual(remapToFormation(F231, players));
  });
});
