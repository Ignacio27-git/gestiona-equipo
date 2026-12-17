import { describe, expect, it } from "vitest";
import {
  assertNever,
  CORRECTABLE_TYPES,
  MATCH_EVENT_TYPES,
  VOIDABLE_TYPES,
  isVoidable,
  sameEventContent,
  type MatchEvent,
  type MatchEventType,
  type RecordedEvent,
} from "@/domain/match/events";

/** Exhaustive switch: adding an event type without handling it breaks the typecheck. */
function describeEvent(event: MatchEvent): string {
  switch (event.type) {
    case "lineup-set":
      return `lineup ${event.starters.length}+${event.bench.length}`;
    case "bench-player-added":
      return `bench+ ${event.playerId}`;
    case "bench-player-removed":
      return `bench- ${event.playerId}`;
    case "period-started":
      return "start";
    case "clock-paused":
      return "pause";
    case "clock-resumed":
      return "resume";
    case "period-ended":
      return "end";
    case "substitution":
      return `${event.outPlayerId}->${event.inPlayerId}`;
    case "void":
      return `void ${event.targetId}`;
    case "goal-scored":
      return `goal ${event.scorer ?? "own-goal"}`;
    case "opponent-goal-scored":
      return "opponent goal";
    case "late-substitution":
      return `late ${event.outPlayerId}->${event.inPlayerId} p${event.minute.period} m${event.minute.minute}`;
    case "formation-changed":
      return `formation ${event.formationId} ${event.slots.length}`;
    case "positions-swapped":
      return `swap ${event.firstPlayerId}<->${event.secondPlayerId}`;
    case "player-moved":
      return `move ${event.playerId}->${event.slotId}`;
    default:
      return assertNever(event);
  }
}

describe("VOIDABLE_TYPES", () => {
  it("lists exactly the voidable event types", () => {
    expect([...VOIDABLE_TYPES].sort()).toEqual(
      [
        "clock-paused",
        "clock-resumed",
        "formation-changed",
        "goal-scored",
        "late-substitution",
        "opponent-goal-scored",
        "period-ended",
        "player-moved",
        "positions-swapped",
        "substitution",
        "void",
      ].sort(),
    );
  });

  it("CORRECTABLE_TYPES lists the goal and substitution types a coach can correct", () => {
    expect([...CORRECTABLE_TYPES]).toEqual([
      "goal-scored",
      "opponent-goal-scored",
      "substitution",
      "late-substitution",
      "formation-changed",
      "positions-swapped",
      "player-moved",
    ]);
    expect(CORRECTABLE_TYPES.every(isVoidable)).toBe(true);
  });

  it("isVoidable is true for voidable types", () => {
    const voidable: MatchEventType[] = [
      "substitution",
      "clock-paused",
      "clock-resumed",
      "period-ended",
      "void",
      "goal-scored",
      "opponent-goal-scored",
      "late-substitution",
      "formation-changed",
      "positions-swapped",
      "player-moved",
    ];
    expect(voidable.map(isVoidable)).toEqual(voidable.map(() => true));
  });

  it("isVoidable is false for lineup, period start and bench changes", () => {
    const fixed: MatchEventType[] = ["lineup-set", "period-started", "bench-player-added", "bench-player-removed"];
    expect(fixed.map(isVoidable)).toEqual([false, false, false, false]);
  });
});

describe("MATCH_EVENT_TYPES", () => {
  it("lists every event type exactly once", () => {
    expect([...MATCH_EVENT_TYPES].sort()).toEqual(
      [
        "lineup-set",
        "bench-player-added",
        "bench-player-removed",
        "period-started",
        "clock-paused",
        "clock-resumed",
        "period-ended",
        "substitution",
        "void",
        "goal-scored",
        "opponent-goal-scored",
        "late-substitution",
        "formation-changed",
        "positions-swapped",
        "player-moved",
      ].sort(),
    );
    expect(new Set(MATCH_EVENT_TYPES).size).toBe(MATCH_EVENT_TYPES.length);
  });
});

describe("MatchEvent union", () => {
  it("is handled exhaustively by a switch", () => {
    const events: MatchEvent[] = [
      { id: "a", at: 0, type: "lineup-set", starters: ["p1", "p2"], bench: ["p3"] },
      { id: "b", at: 0, type: "bench-player-added", playerId: "p4" },
      { id: "c", at: 0, type: "bench-player-removed", playerId: "p4" },
      { id: "d", at: 0, type: "period-started" },
      { id: "e", at: 0, type: "clock-paused" },
      { id: "f", at: 0, type: "clock-resumed" },
      { id: "g", at: 0, type: "period-ended" },
      { id: "h", at: 0, type: "substitution", outPlayerId: "p1", inPlayerId: "p3" },
      { id: "i", at: 0, type: "void", targetId: "h" },
      { id: "j", at: 0, type: "goal-scored", scorer: "p1" },
      { id: "k", at: 0, type: "goal-scored", opponentOwnGoal: true, minute: { period: 1, minute: 2 } },
      { id: "l", at: 0, type: "opponent-goal-scored" },
      { id: "m", at: 0, type: "late-substitution", outPlayerId: "p1", inPlayerId: "p3", minute: { period: 1, minute: 8 } },
      { id: "n", at: 0, type: "formation-changed", formationId: "f7-2-3-1", slots: [{ slotId: "gk", playerId: "p1" }] },
      { id: "o", at: 0, type: "positions-swapped", firstPlayerId: "p1", secondPlayerId: "p2" },
      { id: "q", at: 0, type: "player-moved", playerId: "p1", slotId: "fwd-1" },
    ];
    expect(events.map(describeEvent)).toEqual([
      "lineup 2+1",
      "bench+ p4",
      "bench- p4",
      "start",
      "pause",
      "resume",
      "end",
      "p1->p3",
      "void h",
      "goal p1",
      "goal own-goal",
      "opponent goal",
      "late p1->p3 p1 m8",
      "formation f7-2-3-1 1",
      "swap p1<->p2",
      "move p1->fwd-1",
    ]);
  });

  it("assertNever throws for an unknown runtime value", () => {
    expect(() => assertNever("surprise" as never)).toThrow("Unexpected value");
  });

  it("RecordedEvent adds the store-assigned sequence", () => {
    const recorded: RecordedEvent = { id: "a", at: 5, type: "period-started", sequence: 1 };
    expect(recorded.sequence).toBe(1);
  });
});

describe("sameEventContent of tactical events", () => {
  it("treats a retried formation change as the same content and other slots as different", () => {
    const a: MatchEvent = { id: "f", at: 1, type: "formation-changed", formationId: "f7-2-3-1", slots: [{ slotId: "gk", playerId: "p1" }] };
    expect(sameEventContent(a, { ...a })).toBe(true);
    expect(sameEventContent(a, { ...a, slots: [{ slotId: "gk", playerId: "p2" }] })).toBe(false);
  });
});

describe("sameEventContent", () => {
  const lineup: MatchEvent = { id: "l", at: 5, type: "lineup-set", starters: ["a", "b"], bench: ["c"] };

  it("ignores the store-assigned sequence and key order", () => {
    const stored: RecordedEvent = { sequence: 9, bench: ["c"], starters: ["a", "b"], type: "lineup-set", at: 5, id: "l" };
    expect(sameEventContent(stored, lineup)).toBe(true);
    expect(sameEventContent(lineup, { ...lineup })).toBe(true);
  });

  it("detects a different field, array content or type", () => {
    expect(sameEventContent(lineup, { ...lineup, at: 6 })).toBe(false);
    expect(sameEventContent(lineup, { ...lineup, starters: ["b", "a"] })).toBe(false);
    expect(sameEventContent({ id: "x", at: 1, type: "clock-paused" }, { id: "x", at: 1, type: "clock-resumed" })).toBe(false);
    expect(
      sameEventContent(
        { id: "v", at: 1, type: "void", targetId: "a" },
        { id: "v", at: 1, type: "void", targetId: "b" },
      ),
    ).toBe(false);
  });

  it("treats reordered keys of a nested object as the same content", () => {
    const a = { id: "g", at: 1, type: "goal-scored", scorer: "p1", minute: { period: 1, minute: 3 } };
    const b = { minute: { minute: 3, period: 1 }, scorer: "p1", type: "goal-scored", at: 1, id: "g" };
    expect(sameEventContent(a as unknown as MatchEvent, b as unknown as MatchEvent)).toBe(true);
  });

  it("still detects a differing nested value and keeps array order significant", () => {
    const a = { id: "g", at: 1, type: "goal-scored", scorer: "p1", minute: { period: 1, minute: 3 } };
    const b = { id: "g", at: 1, type: "goal-scored", scorer: "p1", minute: { minute: 4, period: 1 } };
    expect(sameEventContent(a as unknown as MatchEvent, b as unknown as MatchEvent)).toBe(false);
    const lineupA = { id: "l", at: 1, type: "lineup-set", starters: [{ x: 1, y: 2 }, "b"], bench: [] };
    const lineupB = { id: "l", at: 1, type: "lineup-set", starters: ["b", { y: 2, x: 1 }], bench: [] };
    expect(sameEventContent(lineupA as unknown as MatchEvent, lineupB as unknown as MatchEvent)).toBe(false);
  });
});
