import { describe, expect, test } from "vitest";

import type { PitchSelection } from "@/app/_components/formation/pitch-selection";
import { IDLE, pitchSelection } from "@/app/_components/formation/pitch-selection";
import {
  dragAccepted,
  formationChangeEvent,
  freeSlotIds,
  materialiseEvent,
  previewLayout,
  selectionEvent,
  slotOccupants,
  type DragContext,
} from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/live-tactics";
import type { LiveFormation } from "@/application/match/live-view";
import { findFormation } from "@/application/team/presentation";

const F7_321 = findFormation("f7-3-2-1", 7)!;
const F7_231 = findFormation("f7-2-3-1", 7)!;
const SLOTS = ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"];
const FULL: LiveFormation = {
  formationId: "f7-3-2-1",
  slots: SLOTS.map((slotId, index) => ({ slotId, playerId: `p${index + 1}` })),
  derived: false,
};
const SIX: LiveFormation = { ...FULL, slots: FULL.slots.slice(0, 6) };

const live = (over: Partial<DragContext> = {}): DragContext => ({ mode: "live", pitchSlots: true, free: new Set(), ...over });
const pitch = (playerId: string) => ({ place: "pitch" as const, playerId });
const bench = (playerId: string) => ({ place: "bench" as const, playerId });

describe("dragAccepted", () => {
  test("a pitch magnet dropped on another pitch magnet is a swap, only from kickoff on (S32, S40)", () => {
    expect(dragAccepted(pitch("p1"), pitch("p2"), live())).toBe(true);
    expect(dragAccepted(pitch("p1"), pitch("p2"), { mode: "before-kickoff", pitchSlots: true, free: new Set() })).toBe(false);
  });

  test("pitch and bench trade places in both directions, also before kickoff (the 1.8 drag)", () => {
    expect(dragAccepted(pitch("p1"), bench("p8"), live())).toBe(true);
    expect(dragAccepted(bench("p8"), pitch("p1"), live())).toBe(true);
    expect(dragAccepted(bench("p8"), pitch("p1"), { mode: "before-kickoff", pitchSlots: true, free: new Set() })).toBe(true);
    expect(dragAccepted(bench("p8"), bench("p9"), live())).toBe(false);
  });

  test("a pitch magnet may land on a free slot, never a taken one, and a bench magnet never does (S38)", () => {
    const ctx = live({ free: new Set(["fwd-1"]) });
    expect(dragAccepted(pitch("p1"), { place: "slot", slotId: "fwd-1" }, ctx)).toBe(true);
    expect(dragAccepted(pitch("p1"), { place: "slot", slotId: "mid-1" }, ctx)).toBe(false);
    expect(dragAccepted(bench("p8"), { place: "slot", slotId: "fwd-1" }, ctx)).toBe(false);
  });

  test("without a slotted pitch (list fallback) two pitch magnets are not a swap", () => {
    expect(dragAccepted(pitch("p1"), pitch("p2"), live({ pitchSlots: false }))).toBe(false);
    expect(dragAccepted(pitch("p1"), bench("p8"), live({ pitchSlots: false }))).toBe(true);
  });

  test("a closed console (previewing a formation, match over) accepts nothing; zones and out magnets never", () => {
    const closed: DragContext = { mode: "closed", pitchSlots: true, free: new Set(["fwd-1"]) };
    expect(dragAccepted(pitch("p1"), bench("p8"), closed)).toBe(false);
    expect(dragAccepted(pitch("p1"), { place: "zone", zone: "bench" }, live())).toBe(false);
    expect(dragAccepted({ place: "out", playerId: "p1" }, pitch("p2"), live())).toBe(false);
  });
});

describe("selectionEvent", () => {
  test("two pitch players are a positions-swapped body", () => {
    const swap = pitchSelection(pitchSelection(IDLE, { type: "tap", pick: pitch("p1") }), { type: "tap", pick: pitch("p2") });
    expect(selectionEvent(swap)).toEqual({ type: "positions-swapped", firstPlayerId: "p1", secondPlayerId: "p2" });
  });

  test("a pitch player and a free slot are a player-moved body; a bench player and a slot are nothing (S20)", () => {
    const move: PitchSelection = { kind: "move", pick: pitch("p1"), slotId: "fwd-1" };
    expect(selectionEvent(move)).toEqual({ type: "player-moved", playerId: "p1", slotId: "fwd-1" });
    expect(selectionEvent({ kind: "move", pick: bench("p8"), slotId: "fwd-1" })).toBeNull();
  });

  test("a substitution, a single pick and idle make no tactical event", () => {
    expect(selectionEvent({ kind: "substitution", out: "p1", in: "p8" })).toBeNull();
    expect(selectionEvent({ kind: "one", pick: pitch("p1") })).toBeNull();
    expect(selectionEvent(IDLE)).toBeNull();
  });

  test("the re-pick habit is gone: a second pitch pick is a swap selection, never a new out player (S34)", () => {
    const draft = pitchSelection(pitchSelection(IDLE, { type: "tap", pick: pitch("p1") }), { type: "tap", pick: bench("p8") });
    expect(draft).toEqual({ kind: "substitution", out: "p1", in: "p8" });
    const next = pitchSelection(draft, { type: "tap", pick: pitch("p2") });
    expect(next).toEqual({ kind: "swap", first: "p1", second: "p2" });
    const swap = pitchSelection(pitchSelection(IDLE, { type: "tap", pick: pitch("p1") }), { type: "tap", pick: pitch("p2") });
    expect(swap).toEqual({ kind: "swap", first: "p1", second: "p2" });
  });
});

describe("formation events", () => {
  test("formationChangeEvent carries the whole new pair in slot order", () => {
    const layout = previewLayout(F7_321, FULL.slots, F7_231);
    expect(formationChangeEvent("f7-2-3-1", layout)).toEqual({ type: "formation-changed", formationId: "f7-2-3-1", slots: layout });
    expect(layout).toHaveLength(7);
    expect(layout.find((entry) => entry.slotId === "gk")?.playerId).toBe("p1");
  });

  test("materialiseEvent writes the derived pair as it was shown (S29)", () => {
    expect(materialiseEvent({ ...FULL, derived: true })).toEqual({ type: "formation-changed", formationId: "f7-3-2-1", slots: FULL.slots });
  });
});

describe("slot helpers", () => {
  test("freeSlotIds lists the empty slots of the formation", () => {
    expect(freeSlotIds(F7_321, SIX.slots)).toEqual(new Set(["fwd-1"]));
    expect(freeSlotIds(F7_321, FULL.slots).size).toBe(0);
  });

  test("slotOccupants keeps only slots of the formation whose player is on the pitch rows; null when somebody is unslotted", () => {
    const rows = FULL.slots.map((entry) => ({ id: entry.playerId }));
    expect(slotOccupants(F7_321, FULL.slots, rows)?.map((occupant) => occupant.slotId)).toEqual(SLOTS);
    expect(slotOccupants(F7_321, SIX.slots, rows)).toBeNull();
    expect(slotOccupants(F7_321, SIX.slots, rows.slice(0, 6))).toHaveLength(6);
  });
});
