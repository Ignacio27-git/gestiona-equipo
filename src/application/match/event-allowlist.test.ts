import { describe, expect, it } from "vitest";

import type { MatchEvent, RecordedEvent } from "@/domain/match";

import { checkAllowed, undoablePeriodEnd } from "./event-allowlist";

let sequence = 0;
const rec = (event: MatchEvent): RecordedEvent => ({ ...event, sequence: ++sequence });
const log = (...events: MatchEvent[]): RecordedEvent[] => {
  sequence = 0;
  return events.map(rec);
};

const start1: MatchEvent = { id: "s1", at: 10, type: "period-started" };
const end1: MatchEvent = { id: "pe1", at: 20, type: "period-ended" };
const start2: MatchEvent = { id: "s2", at: 30, type: "period-started" };
const end2: MatchEvent = { id: "pe2", at: 40, type: "period-ended" };
const lineup: MatchEvent = { id: "l", at: 1, type: "lineup-set", starters: ["a"], bench: ["b"] };
const voidOf = (id: string, targetId: string): MatchEvent => ({ id, at: 25, type: "void", targetId });

describe("checkAllowed", () => {
  it.each<MatchEvent>([
    start1,
    { id: "p", at: 15, type: "clock-paused" },
    { id: "r", at: 16, type: "clock-resumed" },
    end1,
    { id: "sub", at: 15, type: "substitution", outPlayerId: "a", inPlayerId: "b" },
    lineup,
  ])("accepts $type before any restriction applies", (event) => {
    expect(checkAllowed(log(), event)).toEqual({ ok: true, value: event });
  });

  it.each<MatchEvent>([
    { id: "x", at: 5, type: "bench-player-added", playerId: "z" },
    { id: "x", at: 5, type: "bench-player-removed", playerId: "b" },
    { id: "x", at: 5, type: "goal-scored", scorer: "a" },
    { id: "x", at: 5, type: "opponent-goal-scored" },
  ])("rejects $type as event-not-allowed, before and after kickoff", (event) => {
    expect(checkAllowed(log(), event)).toEqual({ ok: false, error: { kind: "event-not-allowed" } });
    expect(checkAllowed(log(lineup, start1), event)).toEqual({ ok: false, error: { kind: "event-not-allowed" } });
  });

  it("rejects a lineup once a period has started (match-started)", () => {
    expect(checkAllowed(log(lineup, start1), { ...lineup, id: "l2", at: 50 })).toEqual({
      ok: false,
      error: { kind: "match-started" },
    });
  });

  it("allows replacing the lineup before kickoff", () => {
    expect(checkAllowed(log(lineup), { ...lineup, id: "l2", at: 5 }).ok).toBe(true);
  });

  describe("void", () => {
    it("accepts the void of the last period end while no later period has started (S4.5)", () => {
      expect(checkAllowed(log(lineup, start1, end1), voidOf("v", "pe1"))).toEqual({ ok: true, value: voidOf("v", "pe1") });
    });

    it("rejects it once the next period has started (S4.6)", () => {
      expect(checkAllowed(log(lineup, start1, end1, start2), voidOf("v", "pe1"))).toEqual({
        ok: false,
        error: { kind: "undo-not-allowed" },
      });
    });

    it("only allows the last period end, not an earlier one", () => {
      const stored = log(lineup, start1, end1, start2, end2);
      expect(checkAllowed(stored, voidOf("v", "pe1")).ok).toBe(false);
      expect(checkAllowed(stored, voidOf("v", "pe2")).ok).toBe(true);
    });

    it.each([
      ["a substitution", { id: "sub", at: 15, type: "substitution", outPlayerId: "a", inPlayerId: "b" } as MatchEvent],
      ["a pause", { id: "sub", at: 15, type: "clock-paused" } as MatchEvent],
    ])("rejects the void of %s", (_name, target) => {
      expect(checkAllowed(log(lineup, start1, target), voidOf("v", "sub"))).toEqual({
        ok: false,
        error: { kind: "undo-not-allowed" },
      });
    });

    it("rejects an unknown target and an already voided period end", () => {
      expect(checkAllowed(log(lineup, start1, end1), voidOf("v", "nope")).ok).toBe(false);
      expect(checkAllowed(log(lineup, start1, end1, voidOf("v1", "pe1")), voidOf("v2", "pe1")).ok).toBe(false);
    });
  });
});

describe("undoablePeriodEnd", () => {
  it("is the last period end while no later period has started", () => {
    expect(undoablePeriodEnd(log(lineup, start1, end1))).toBe("pe1");
    expect(undoablePeriodEnd(log(lineup, start1, end1, start2, end2))).toBe("pe2");
  });

  it("is null while a period runs, once the next one started, after an undo and with an empty log", () => {
    expect(undoablePeriodEnd(log())).toBeNull();
    expect(undoablePeriodEnd(log(lineup, start1))).toBeNull();
    expect(undoablePeriodEnd(log(lineup, start1, end1, start2))).toBeNull();
    expect(undoablePeriodEnd(log(lineup, start1, end1, voidOf("v", "pe1")))).toBeNull();
  });

  it("becomes undoable again with the next end after an undo", () => {
    expect(undoablePeriodEnd(log(lineup, start1, end1, voidOf("v", "pe1"), end2))).toBe("pe2");
  });
});
