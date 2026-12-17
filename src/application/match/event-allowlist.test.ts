import { describe, expect, it } from "vitest";

import type { MatchEvent, RecordedEvent } from "@/domain/match";

import { checkAllowed, correctionEntries, undoablePeriodEnd } from "./event-allowlist";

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
const goal: MatchEvent = { id: "g", at: 12, type: "goal-scored", scorer: "a" };
const correctable: [string, MatchEvent][] = [
  ["goal", goal],
  ["opponent goal", { id: "og", at: 12, type: "opponent-goal-scored" }],
  ["substitution", { id: "sb", at: 12, type: "substitution", outPlayerId: "a", inPlayerId: "b" }],
  ["late substitution", { id: "ls", at: 50, type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 3 } }],
];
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
      ["a pause", { id: "sub", at: 15, type: "clock-paused" } as MatchEvent],
      ["a resume", { id: "sub", at: 15, type: "clock-resumed" } as MatchEvent],
      ["a period start", { id: "sub", at: 15, type: "period-started" } as MatchEvent],
      ["a lineup", lineup],
    ])("rejects the void of %s (MC6.6)", (_name, target) => {
      expect(checkAllowed(log(lineup, start1, target), voidOf("v", "sub"))).toEqual({
        ok: false,
        error: { kind: "undo-not-allowed" },
      });
    });

    it.each(correctable)("accepts the void of an effective %s (MC6)", (_name, target) => {
      const stored = log(lineup, start1, end1, target);
      expect(checkAllowed(stored, voidOf("v", target.id))).toEqual({ ok: true, value: voidOf("v", target.id) });
    });

    it.each(correctable)("rejects a second void of an already voided %s, offers the restore instead", (_name, target) => {
      const stored = log(lineup, start1, end1, target, voidOf("v1", target.id));
      expect(checkAllowed(stored, voidOf("v2", target.id))).toEqual({ ok: false, error: { kind: "undo-not-allowed" } });
      expect(checkAllowed(stored, voidOf("v2", "v1"))).toEqual({ ok: true, value: voidOf("v2", "v1") });
    });

    it("rejects the void of a void that is itself voided, and of a void over a non-correctable target", () => {
      const stored = log(lineup, start1, end1, goal, voidOf("v1", "g"), voidOf("v2", "v1"));
      expect(checkAllowed(stored, voidOf("v3", "v1")).ok).toBe(false);
      const pause: MatchEvent = { id: "p", at: 15, type: "clock-paused" };
      expect(checkAllowed(log(lineup, start1, pause, voidOf("v1", "p")), voidOf("v2", "v1"))).toEqual({
        ok: false,
        error: { kind: "undo-not-allowed" },
      });
    });

    it("keeps refusing the restore of a voided period end that a later period locks", () => {
      const stored = log(lineup, start1, end1, voidOf("v1", "pe1"), start2);
      expect(checkAllowed(stored, voidOf("v2", "v1"))).toEqual({ ok: false, error: { kind: "undo-not-allowed" } });
    });

    it("admits goal voids after the match ended (LM3, LM4.1)", () => {
      const stored = log(lineup, start1, end1, start2, end2, goal);
      expect(checkAllowed(stored, voidOf("v", "g")).ok).toBe(true);
      expect(checkAllowed(stored, voidOf("v", "pe1")).ok).toBe(false);
    });

    it("rejects an unknown target and an already voided period end", () => {
      expect(checkAllowed(log(lineup, start1, end1), voidOf("v", "nope")).ok).toBe(false);
      expect(checkAllowed(log(lineup, start1, end1, voidOf("v1", "pe1")), voidOf("v2", "pe1")).ok).toBe(false);
    });
  });
});

describe("admitted correction events (LM2.1)", () => {
  it.each<MatchEvent>([
    { id: "x", at: 5, type: "goal-scored", scorer: "a" },
    { id: "x", at: 5, type: "goal-scored", opponentOwnGoal: true },
    { id: "x", at: 5, type: "opponent-goal-scored" },
    { id: "x", at: 5, type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 2 } },
  ])("accepts $type during and after the match (LM3.1)", (event) => {
    expect(checkAllowed(log(lineup, start1), event)).toEqual({ ok: true, value: event });
    expect(checkAllowed(log(lineup, start1, end1, start2, end2), event)).toEqual({ ok: true, value: event });
  });
});

describe("correctionEntries", () => {
  it("lists correctable events in canonical order with their void state", () => {
    const [, , sub, late] = correctable.map(([, event]) => event);
    const stored = log(lineup, start1, goal, sub!, late!, voidOf("v1", "g"), voidOf("v2", "pe-none"), end1);
    expect(correctionEntries(stored)).toEqual([
      { eventId: "g", type: "goal-scored", voided: true, voidTargetId: "v1" },
      { eventId: "sb", type: "substitution", voided: false, voidTargetId: null },
      { eventId: "ls", type: "late-substitution", voided: false, voidTargetId: null },
    ]);
  });

  it("goes back to effective after the void is voided, and ignores non-correctable events", () => {
    const stored = log(lineup, start1, goal, voidOf("v1", "g"), voidOf("v2", "v1"), end1);
    expect(correctionEntries(stored)).toEqual([{ eventId: "g", type: "goal-scored", voided: false, voidTargetId: null }]);
    expect(correctionEntries(log(lineup, start1, end1))).toEqual([]);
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

describe("tactical events (R-A2, R-A3)", () => {
  const formation: MatchEvent = { id: "fc", at: 12, type: "formation-changed", formationId: "f7-2-3-1", slots: [{ slotId: "gk", playerId: "a" }] };
  const swap: MatchEvent = { id: "sw", at: 13, type: "positions-swapped", firstPlayerId: "a", secondPlayerId: "b" };
  const move: MatchEvent = { id: "mv", at: 14, type: "player-moved", playerId: "a", slotId: "def-1" };

  it.each([formation, swap, move])("admits $type while the match runs and after it ended (S4)", (event) => {
    expect(checkAllowed(log(lineup, start1), event)).toEqual({ ok: true, value: event });
    expect(checkAllowed(log(lineup, start1, end1, start2, end2), event)).toEqual({ ok: true, value: event });
  });

  it("leaves the kickoff timing to checkAppend, so the allowlist admits it before kickoff too (S5)", () => {
    expect(checkAllowed(log(lineup), swap)).toEqual({ ok: true, value: swap });
  });

  it("admits the void of a tactical event and the restore of that void", () => {
    const stored = log(lineup, start1, formation, swap, move);
    for (const target of ["fc", "sw", "mv"]) expect(checkAllowed(stored, voidOf(`v-${target}`, target)).ok).toBe(true);
    const voided = log(lineup, start1, swap, voidOf("v1", "sw"));
    expect(checkAllowed(voided, voidOf("v2", "v1")).ok).toBe(true);
    expect(checkAllowed(voided, voidOf("v3", "sw")).ok).toBe(false);
  });

  it("lists them as correctable entries with their void state", () => {
    const stored = log(lineup, start1, formation, swap, move, voidOf("v1", "sw"));
    expect(correctionEntries(stored)).toEqual([
      { eventId: "fc", type: "formation-changed", voided: false, voidTargetId: null },
      { eventId: "sw", type: "positions-swapped", voided: true, voidTargetId: "v1" },
      { eventId: "mv", type: "player-moved", voided: false, voidTargetId: null },
    ]);
  });
});
