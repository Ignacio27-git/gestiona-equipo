import { describe, expect, it } from "vitest";
import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import { activeVoidsByTarget, canonicalOrder, resolveVoids } from "@/domain/match/resolve-voids";
import { recorded } from "@/domain/match/test-helpers";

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
