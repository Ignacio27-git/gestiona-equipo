import { describe, expect, it } from "vitest";
import type { LineupSlot } from "@/domain/formation";
import type { MatchEvent } from "@/domain/match/events";
import { applyTactic, layoutFromLineup, reconcileLayout, substituteInLayout, type SlotLayout } from "@/domain/match/slots";

const N = 7;
const SLOT_IDS = ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"];
const PLAYERS = ["a", "b", "c", "d", "e", "f", "g"];
const seat = (players: readonly string[], slotIds: readonly string[] = SLOT_IDS): LineupSlot[] =>
  players.map((playerId, index) => ({ slotId: slotIds[index] as string, playerId }));
const layout321 = (players: readonly string[] = PLAYERS, slotIds: readonly string[] = SLOT_IDS): SlotLayout => ({
  formationId: "f7-3-2-1",
  slots: seat(players, slotIds),
});
const placed = (l: SlotLayout | null) => Object.fromEntries((l?.slots ?? []).map((s) => [s.slotId, s.playerId]));

const swap = (first: string, second: string): Extract<MatchEvent, { type: "positions-swapped" }> => ({
  id: "t",
  at: 1,
  type: "positions-swapped",
  firstPlayerId: first,
  secondPlayerId: second,
});
const move = (playerId: string, slotId: string): Extract<MatchEvent, { type: "player-moved" }> => ({
  id: "t",
  at: 1,
  type: "player-moved",
  playerId,
  slotId,
});
const change = (formationId: string, slots: LineupSlot[]): Extract<MatchEvent, { type: "formation-changed" }> => ({
  id: "t",
  at: 1,
  type: "formation-changed",
  formationId,
  slots,
});

describe("layoutFromLineup", () => {
  it("reads the stored pair as the layout, in formation slot order (S18)", () => {
    const shuffled = [...seat(PLAYERS)].reverse();
    expect(layoutFromLineup({ formationId: "f7-3-2-1", slots: shuffled }, N)).toEqual(layout321());
  });

  it("is null for a legacy lineup with no pair", () => {
    expect(layoutFromLineup({}, N)).toBeNull();
    expect(layoutFromLineup({ formationId: "f7-3-2-1" }, N)).toBeNull();
    expect(layoutFromLineup({ slots: seat(PLAYERS) }, N)).toBeNull();
  });

  it("is null for a formation that is not in the format catalog", () => {
    expect(layoutFromLineup({ formationId: "f8-3-3-1", slots: seat(PLAYERS) }, N)).toBeNull();
    expect(layoutFromLineup({ formationId: "nope", slots: [] }, N)).toBeNull();
  });

  it("drops entries with an unknown slot and repeated slots or players (stored data is never trusted)", () => {
    const result = layoutFromLineup(
      {
        formationId: "f7-3-2-1",
        slots: [
          { slotId: "gk", playerId: "a" },
          { slotId: "xyz", playerId: "b" },
          { slotId: "gk", playerId: "c" },
          { slotId: "def-1", playerId: "a" },
          { slotId: "def-2", playerId: "d" },
        ],
      },
      N,
    );
    expect(result?.slots).toEqual([
      { slotId: "gk", playerId: "a" },
      { slotId: "def-2", playerId: "d" },
    ]);
  });
});

describe("reconcileLayout", () => {
  it("drops slotted players that are not present", () => {
    expect(placed(reconcileLayout(layout321(), ["a", "b", "c", "d", "e", "f"], N))).toEqual({
      gk: "a",
      "def-1": "b",
      "def-2": "c",
      "def-3": "d",
      "mid-1": "e",
      "mid-2": "f",
    });
  });

  it("seats unslotted present players into free slots, slot order then present order", () => {
    const base = layout321(["a", "b"], ["gk", "def-2"]);
    expect(placed(reconcileLayout(base, ["a", "b", "x", "y"], N))).toEqual({ gk: "a", "def-1": "x", "def-2": "b", "def-3": "y" });
  });

  it("leaves overflow unslotted when there are more players than slots", () => {
    const result = reconcileLayout(layout321(), [...PLAYERS, "h"], N);
    expect(result.slots).toHaveLength(7);
    expect(result.slots.map((s) => s.playerId)).not.toContain("h");
  });

  it("does not mutate its input and is deterministic", () => {
    const input = layout321(["a", "b"], ["gk", "def-2"]);
    const snapshot = JSON.parse(JSON.stringify(input));
    expect(reconcileLayout(input, ["a", "b", "x"], N)).toEqual(reconcileLayout(input, ["a", "b", "x"], N));
    expect(input).toEqual(snapshot);
  });
});

describe("substituteInLayout (R-B2)", () => {
  it("the incoming player takes the outgoing player's slot", () => {
    const result = substituteInLayout(layout321(), "c", "h", ["a", "b", "h", "d", "e", "f", "g"], N);
    expect(placed(result)).toMatchObject({ "def-2": "h", gk: "a" });
    expect(result?.slots).toHaveLength(7);
  });

  it("reconciles: a substitute whose slot cannot be taken is seated in a free slot", () => {
    const base = layout321(["a", "b"], ["gk", "def-2"]);
    expect(placed(substituteInLayout(base, "zz", "h", ["a", "b", "h"], N))).toEqual({ gk: "a", "def-1": "h", "def-2": "b" });
  });

  it("is null for a null layout and never mutates", () => {
    expect(substituteInLayout(null, "a", "h", ["h"], N)).toBeNull();
    const input = layout321();
    const snapshot = JSON.parse(JSON.stringify(input));
    substituteInLayout(input, "a", "h", ["h"], N);
    expect(input).toEqual(snapshot);
  });

  it("an incoming player already slotted elsewhere moves to the outgoing slot", () => {
    const result = substituteInLayout(layout321(), "b", "c", ["a", "c", "d", "e", "f", "g"], N);
    expect(placed(result)).toMatchObject({ "def-1": "c" });
    expect(Object.values(placed(result)).filter((id) => id === "c")).toHaveLength(1);
  });
});

describe("applyTactic", () => {
  const present = PLAYERS;

  it("ignores any tactical event before kickoff (not-started)", () => {
    const l = layout321();
    expect(applyTactic(l, swap("a", "b"), present, false, N)).toEqual({ layout: l, ignored: "not-started" });
  });

  it("swap and move need a layout (no-layout), formation change does not", () => {
    expect(applyTactic(null, swap("a", "b"), present, true, N)).toEqual({ layout: null, ignored: "no-layout" });
    expect(applyTactic(null, move("a", "fwd-1"), present, true, N)).toEqual({ layout: null, ignored: "no-layout" });
    const slots = seat(PLAYERS, ["gk", "def-1", "def-2", "mid-1", "mid-2", "mid-3", "fwd-1"]);
    const result = applyTactic(null, change("f7-2-3-1", slots), present, true, N);
    expect(result.ignored).toBeNull();
    expect(result.layout).toEqual({ formationId: "f7-2-3-1", slots });
  });

  it("swaps two slotted players, goalkeeper included (S19, S8)", () => {
    const result = applyTactic(layout321(), swap("a", "c"), present, true, N);
    expect(result.ignored).toBeNull();
    expect(placed(result.layout)).toEqual({ ...placed(layout321()), gk: "c", "def-2": "a" });
  });

  it("a swap of players not both present and slotted is not-on-field", () => {
    const l = layout321();
    expect(applyTactic(l, swap("a", "zz"), present, true, N)).toEqual({ layout: l, ignored: "not-on-field" });
    expect(applyTactic(l, swap("a", "b"), ["a"], true, N)).toEqual({ layout: l, ignored: "not-on-field" });
    expect(applyTactic(l, swap("a", "a"), present, true, N).ignored).not.toBeNull();
  });

  it("moves a player to a free slot and frees the origin (S20)", () => {
    const l = layout321(["a", "b", "c", "d", "e", "f"], ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2"]);
    const result = applyTactic(l, move("b", "fwd-1"), ["a", "b", "c", "d", "e", "f"], true, N);
    expect(result.ignored).toBeNull();
    expect(placed(result.layout)).toEqual({ gk: "a", "def-2": "c", "def-3": "d", "mid-1": "e", "mid-2": "f", "fwd-1": "b" });
  });

  it("a move to an occupied or unknown slot is slot-unavailable, a move of an absent player not-on-field", () => {
    const l = layout321();
    expect(applyTactic(l, move("a", "def-1"), present, true, N)).toEqual({ layout: l, ignored: "slot-unavailable" });
    expect(applyTactic(l, move("a", "xyz"), present, true, N)).toEqual({ layout: l, ignored: "slot-unavailable" });
    expect(applyTactic(l, move("zz", "fwd-1"), present, true, N)).toEqual({ layout: l, ignored: "not-on-field" });
  });

  it("a formation change is applied when the formation exists and the slots cover exactly the present players", () => {
    const slots = seat(PLAYERS, ["fwd-1", "mid-3", "mid-1", "mid-2", "def-1", "def-2", "gk"]);
    const result = applyTactic(layout321(), change("f7-2-3-1", slots), present, true, N);
    expect(result.ignored).toBeNull();
    expect(result.layout?.formationId).toBe("f7-2-3-1");
    expect(result.layout?.slots.map((s) => s.slotId)).toEqual(["gk", "def-1", "def-2", "mid-1", "mid-2", "mid-3", "fwd-1"]);
  });

  it("a formation change that does not fit is ignored with the reason (unknown-formation, slots-mismatch strict)", () => {
    const l = layout321();
    const ok = seat(PLAYERS, ["gk", "def-1", "def-2", "mid-1", "mid-2", "mid-3", "fwd-1"]);
    expect(applyTactic(l, change("f8-3-3-1", ok), present, true, N)).toEqual({ layout: l, ignored: "unknown-formation" });
    expect(applyTactic(l, change("f7-2-3-1", ok.slice(0, 6)), present, true, N)).toEqual({ layout: l, ignored: "slots-mismatch" });
    expect(applyTactic(l, change("f7-2-3-1", [...ok.slice(0, 6), { slotId: "fwd-1", playerId: "zz" }]), present, true, N)).toEqual({
      layout: l,
      ignored: "slots-mismatch",
    });
    expect(applyTactic(l, change("f7-2-3-1", [{ slotId: "xyz", playerId: "a" }, ...ok.slice(1)]), present, true, N).ignored).toBe(
      "slots-mismatch",
    );
    expect(applyTactic(l, change("f7-2-3-1", ok), present.slice(0, 6), true, N)).toEqual({ layout: l, ignored: "slots-mismatch" });
  });

  it("does not mutate the layout, the event or the present list and is deterministic", () => {
    const l = layout321();
    const event = swap("a", "b");
    const lSnap = JSON.parse(JSON.stringify(l));
    const eSnap = JSON.parse(JSON.stringify(event));
    const first = applyTactic(l, event, present, true, N);
    expect(applyTactic(l, event, present, true, N)).toEqual(first);
    expect(l).toEqual(lSnap);
    expect(event).toEqual(eSnap);
    expect(first.layout).not.toBe(l);
  });
});
