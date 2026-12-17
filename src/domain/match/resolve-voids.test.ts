import { describe, expect, it } from "vitest";
import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import { foldMatch } from "@/domain/match/fold";
import { activeVoidsByTarget, canonicalOrder, resolveVoids } from "@/domain/match/resolve-voids";
import { recorded } from "@/domain/match/test-helpers";
import type { MatchFormat } from "@/domain/team";

const sub = (id: string, at: number, out = "p1", inn = "p8"): MatchEvent => ({
  id,
  at,
  type: "substitution",
  outPlayerId: out,
  inPlayerId: inn,
});
const voidOf = (id: string, targetId: string, at = 0): MatchEvent => ({ id, at, type: "void", targetId });
const ids = (events: readonly { id: string }[]) => events.map((event) => event.id);

describe("canonicalOrder", () => {
  it("orders by ascending instant regardless of array order", () => {
    const log: RecordedEvent[] = [
      { id: "late", at: 300, type: "clock-paused", sequence: 1 },
      { id: "early", at: 100, type: "period-started", sequence: 2 },
    ];
    expect(ids(canonicalOrder(log))).toEqual(["early", "late"]);
  });

  it("breaks ties by ascending sequence", () => {
    const log: RecordedEvent[] = [
      { id: "five", at: 100, type: "clock-paused", sequence: 5 },
      { id: "two", at: 100, type: "clock-resumed", sequence: 2 },
    ];
    expect(ids(canonicalOrder(log))).toEqual(["two", "five"]);
  });

  it("returns a copy and leaves the input untouched", () => {
    const log: RecordedEvent[] = [
      { id: "b", at: 2, type: "clock-paused", sequence: 1 },
      { id: "a", at: 1, type: "period-started", sequence: 2 },
    ];
    const ordered = canonicalOrder(log);
    expect(ordered).not.toBe(log);
    expect(ids(log)).toEqual(["b", "a"]);
  });
});

describe("resolveVoids", () => {
  it("keeps every event when there are no voids", () => {
    const log = recorded([{ id: "s", at: 0, type: "period-started" }, sub("x", 10)]);
    const result = resolveVoids(log);
    expect(ids(result.events)).toEqual(["s", "x"]);
    expect(result.warnings).toEqual([]);
  });

  it("removes a voided target and drops the void itself", () => {
    const log = recorded([sub("x", 10), sub("y", 20), voidOf("v", "x", 30)]);
    expect(ids(resolveVoids(log).events)).toEqual(["y"]);
  });

  it("reactivates the original when the void is itself voided", () => {
    const log = recorded([sub("x", 10), voidOf("v1", "x", 20), voidOf("v2", "v1", 30)]);
    const result = resolveVoids(log);
    expect(ids(result.events)).toEqual(["x"]);
    expect(result.warnings).toEqual([]);
  });

  it("voids again on a third level", () => {
    const log = recorded([sub("x", 10), voidOf("v1", "x", 20), voidOf("v2", "v1", 30), voidOf("v3", "v2", 40)]);
    expect(ids(resolveVoids(log).events)).toEqual([]);
  });

  it("combines multiple voids on one target", () => {
    const log = recorded([sub("x", 10), voidOf("v1", "x", 20), voidOf("v2", "x", 30), voidOf("v3", "v1", 40)]);
    // v1 is voided, but v2 still voids x.
    expect(ids(resolveVoids(log).events)).toEqual([]);
  });

  it("resolves by sequence, not by instant", () => {
    const log = recorded([sub("x", 500), voidOf("v", "x", 100)]);
    expect(ids(resolveVoids(log).events)).toEqual([]);
  });

  it("ignores a void of an unknown target with a warning", () => {
    const log = recorded([sub("x", 10), voidOf("v", "ghost", 20)]);
    const result = resolveVoids(log);
    expect(ids(result.events)).toEqual(["x"]);
    expect(result.warnings).toEqual([{ code: "void-ignored", eventId: "v" }]);
  });

  it("ignores a void whose target has a higher sequence", () => {
    const log: RecordedEvent[] = [
      { id: "v", at: 5, type: "void", targetId: "x", sequence: 1 },
      { id: "x", at: 10, type: "substitution", outPlayerId: "p1", inPlayerId: "p8", sequence: 2 },
    ];
    const result = resolveVoids(log);
    expect(ids(result.events)).toEqual(["x"]);
    expect(result.warnings).toEqual([{ code: "void-ignored", eventId: "v" }]);
  });

  it("ignores a void of a non-voidable event with a warning", () => {
    const log = recorded([
      { id: "s", at: 0, type: "period-started" },
      { id: "b", at: 1, type: "bench-player-added", playerId: "p9" },
      voidOf("v1", "s", 2),
      voidOf("v2", "b", 3),
    ]);
    const result = resolveVoids(log);
    expect(ids(result.events)).toEqual(["s", "b"]);
    expect(result.warnings).toEqual([
      { code: "void-ignored", eventId: "v1" },
      { code: "void-ignored", eventId: "v2" },
    ]);
  });

  it("emits a period-reopened marker in place of a voided period end", () => {
    const log = recorded([
      { id: "s", at: 0, type: "period-started" },
      { id: "e", at: 100, type: "period-ended" },
      voidOf("v", "e", 200),
    ]);
    const result = resolveVoids(log);
    expect(result.events).toEqual([
      { id: "s", at: 0, type: "period-started", sequence: 1 },
      { id: "e", at: 100, type: "period-reopened", sequence: 2 },
    ]);
  });

  it("keeps the period end when its void is voided", () => {
    const log = recorded([
      { id: "s", at: 0, type: "period-started" },
      { id: "e", at: 100, type: "period-ended" },
      voidOf("v1", "e", 200),
      voidOf("v2", "v1", 300),
    ]);
    expect(resolveVoids(log).events.map((event) => event.type)).toEqual(["period-started", "period-ended"]);
  });

  it("returns events in canonical order and warnings in canonical order", () => {
    const log: RecordedEvent[] = [
      { id: "vb", at: 400, type: "void", targetId: "ghost2", sequence: 4 },
      { id: "y", at: 300, type: "substitution", outPlayerId: "p2", inPlayerId: "p9", sequence: 3 },
      { id: "va", at: 100, type: "void", targetId: "ghost1", sequence: 2 },
      { id: "x", at: 50, type: "substitution", outPlayerId: "p1", inPlayerId: "p8", sequence: 1 },
    ];
    const result = resolveVoids(log);
    expect(ids(result.events)).toEqual(["x", "y"]);
    expect(result.warnings.map((warning) => warning.eventId)).toEqual(["va", "vb"]);
  });
});

describe("activeVoidsByTarget", () => {
  const late = (id: string, at: number): MatchEvent => ({
    id,
    at,
    type: "late-substitution",
    outPlayerId: "p1",
    inPlayerId: "p8",
    minute: { period: 1, minute: 3 },
  });

  it("maps a voided target to its active void", () => {
    const log = recorded([{ id: "s", at: 0, type: "period-started" }, late("l", 10), voidOf("v", "l", 20)]);
    expect([...activeVoidsByTarget(log)]).toEqual([["l", "v"]]);
  });

  it("drops the mapping when the void is itself voided (void of void, MC6.4)", () => {
    const log = recorded([
      { id: "s", at: 0, type: "period-started" },
      late("l", 10),
      voidOf("v1", "l", 20),
      voidOf("v2", "v1", 30),
    ]);
    expect([...activeVoidsByTarget(log)]).toEqual([["v1", "v2"]]);
  });

  it("ignores unusable voids (unknown or non-voidable target)", () => {
    const log = recorded([{ id: "s", at: 0, type: "period-started" }, voidOf("v1", "ghost", 20), voidOf("v2", "s", 30)]);
    expect(activeVoidsByTarget(log).size).toBe(0);
  });

  it("a voided late substitution leaves the effective events and raises no warning (MC6.7)", () => {
    const log = recorded([{ id: "s", at: 0, type: "period-started" }, late("l", 10), voidOf("v", "l", 20)]);
    const result = resolveVoids(log);
    expect(result.events.map((event) => event.id)).toEqual(["s"]);
    expect(result.warnings).toEqual([]);
  });
});

describe("resolveVoids with tactical events (layout recompute)", () => {
  const STARTERS = ["a", "b", "c", "d", "e", "f", "g"];
  const SLOT_IDS = ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"];
  const F7: MatchFormat = {
    playersOnField: 7,
    periods: 2,
    periodMinutes: 25,
    substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
  };
  const lineup: MatchEvent = {
    id: "l",
    at: 0,
    type: "lineup-set",
    starters: STARTERS,
    bench: ["h"],
    formationId: "f7-3-2-1",
    slots: STARTERS.map((playerId, index) => ({ slotId: SLOT_IDS[index] as string, playerId })),
  };
  const start: MatchEvent = { id: "s", at: 0, type: "period-started" };
  const swap = (id: string, at: number, first: string, second: string): MatchEvent => ({
    id,
    at,
    type: "positions-swapped",
    firstPlayerId: first,
    secondPlayerId: second,
  });
  const fold = (events: readonly MatchEvent[]) => foldMatch(resolveVoids(recorded(events)).events, F7, 1_000_000);
  const placed = (events: readonly MatchEvent[]) => {
    const result = fold(events);
    return { at: Object.fromEntries((result.layout?.slots ?? []).map((s) => [s.slotId, s.playerId])), warnings: result.warnings };
  };

  it("voiding a swap puts both players back in their previous slots (S24)", () => {
    const { at, warnings } = placed([lineup, start, swap("t", 10, "a", "b"), voidOf("v", "t", 20)]);
    expect(at).toMatchObject({ gk: "a", "def-1": "b" });
    expect(warnings).toEqual([]);
  });

  it("a swap that follows a voided substitution warns and has no effect, nothing is mutated (S25)", () => {
    const log = recorded([lineup, start, sub("u", 10, "a", "h"), swap("t", 20, "h", "b"), voidOf("v", "u", 30)]);
    const snapshot = JSON.parse(JSON.stringify(log));
    const result = foldMatch(resolveVoids(log).events, F7, 1_000_000);
    expect(result.warnings).toEqual([{ code: "tactic-ignored", eventId: "t", reason: "not-on-field" }]);
    expect(Object.fromEntries((result.layout?.slots ?? []).map((s) => [s.slotId, s.playerId]))).toMatchObject({ gk: "a", "def-1": "b" });
    expect(log).toEqual(snapshot);
  });

  it("restoring the substitution makes the later swap take effect again (S26, S11)", () => {
    const events = [lineup, start, sub("u", 10, "a", "h"), swap("t", 20, "h", "b"), voidOf("v", "u", 30), voidOf("r", "v", 40)];
    const { at, warnings } = placed(events);
    expect(warnings).toEqual([]);
    expect(at).toMatchObject({ gk: "b", "def-1": "h" });
  });

  it("voiding a formation change returns to the prior formation and the later swap applies when it fits (S27)", () => {
    const slots231 = ["gk", "def-1", "def-2", "mid-1", "mid-2", "mid-3", "fwd-1"].map((slotId, index) => ({
      slotId,
      playerId: STARTERS[index] as string,
    }));
    const fc: MatchEvent = { id: "fc", at: 10, type: "formation-changed", formationId: "f7-2-3-1", slots: slots231 };
    const events = [lineup, start, fc, swap("t", 20, "a", "b"), voidOf("v", "fc", 30)];
    const result = fold(events);
    expect(result.layout?.formationId).toBe("f7-3-2-1");
    expect(result.warnings).toEqual([]);
    expect(Object.fromEntries((result.layout?.slots ?? []).map((s) => [s.slotId, s.playerId]))).toMatchObject({ gk: "b", "def-1": "a" });
  });

  it("voiding a formation change makes a later formation-dependent move warn when it no longer fits (S27)", () => {
    const slots231 = ["gk", "def-1", "def-2", "mid-1", "mid-2", "mid-3", "fwd-1"].map((slotId, index) => ({
      slotId,
      playerId: STARTERS[index] as string,
    }));
    const fc: MatchEvent = { id: "fc", at: 10, type: "formation-changed", formationId: "f7-2-3-1", slots: slots231 };
    const mv: MatchEvent = { id: "m", at: 20, type: "player-moved", playerId: "g", slotId: "mid-3" };
    const withFc = fold([lineup, start, fc, mv]);
    expect(withFc.warnings).toEqual([{ code: "tactic-ignored", eventId: "m", reason: "slot-unavailable" }]);
    expect(fold([lineup, start, fc, voidOf("v", "fc", 15), mv]).warnings).toEqual([
      { code: "tactic-ignored", eventId: "m", reason: "slot-unavailable" },
    ]);
  });

  it("skips an event type this code does not know, warns unknown-event-ignored and never reaches the fold (D6c)", () => {
    const log = recorded([lineup, start, { id: "x", at: 5, type: "future-event" } as unknown as MatchEvent, sub("u", 10, "a", "h")]);
    const resolved = resolveVoids(log);
    expect(ids(resolved.events)).toEqual(["l", "s", "u"]);
    expect(resolved.warnings).toEqual([{ code: "unknown-event-ignored", eventId: "x" }]);
    expect(() => foldMatch(resolved.events, F7, 1_000_000)).not.toThrow();
  });

  it("a void aimed at an unknown event type is void-ignored, and unknown events are kept out of the void chains", () => {
    const log = recorded([lineup, { id: "x", at: 5, type: "future-event" } as unknown as MatchEvent, voidOf("v", "x", 6)]);
    const resolved = resolveVoids(log);
    expect(resolved.warnings).toContainEqual({ code: "void-ignored", eventId: "v" });
    expect(resolved.warnings).toContainEqual({ code: "unknown-event-ignored", eventId: "x" });
    expect(ids(resolved.events)).toEqual(["l"]);
  });
});
