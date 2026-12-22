import { describe, expect, it } from "vitest";
import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import { projectMatch } from "@/domain/match/project";
import { SCORE_EVENT_TYPES, scoreEvents } from "@/domain/match/score-events";
import { recorded } from "@/domain/match/test-helpers";
import type { MatchFormat } from "@/domain/team";

const F7: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 3 } },
};
const MIN = 60_000;
const STARTERS = ["a", "b", "c", "d", "e", "f", "g"];
const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: STARTERS, bench: ["h", "i"] };

/** An event the current code does not know (a future type stored by a newer client). */
const mystery = { id: "mystery", at: 3 * MIN, type: "mystery-event" } as unknown as MatchEvent;

const LOGS: Record<string, { events: MatchEvent[]; now: number }> = {
  "late substitution and goals with manual minutes": {
    now: 70 * MIN,
    events: [
      lineup,
      { id: "s1", at: 0, type: "period-started" },
      { id: "g1", at: 5 * MIN, type: "goal-scored", scorer: "d" },
      { id: "g2", at: 6 * MIN, type: "opponent-goal-scored", minute: { period: 1, minute: 2 } },
      { id: "ls", at: 9 * MIN, type: "late-substitution", outPlayerId: "e", inPlayerId: "h", minute: { period: 1, minute: 4 } },
      { id: "g3", at: 10 * MIN, type: "goal-scored", scorer: "h", minute: { period: 1, minute: 8 } },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ],
  },
  "void of a void of a goal": {
    now: 70 * MIN,
    events: [
      lineup,
      { id: "s1", at: 0, type: "period-started" },
      { id: "g1", at: 5 * MIN, type: "goal-scored", scorer: "d" },
      { id: "g2", at: 6 * MIN, type: "goal-scored", scorer: "f" },
      { id: "v1", at: 7 * MIN, type: "void", targetId: "g1" },
      { id: "v2", at: 8 * MIN, type: "void", targetId: "v1" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ],
  },
  "voided period end": {
    now: 70 * MIN,
    events: [
      lineup,
      { id: "s1", at: 0, type: "period-started" },
      { id: "g1", at: 5 * MIN, type: "goal-scored", scorer: "d" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
      { id: "v1", at: 26 * MIN, type: "void", targetId: "e1" },
      { id: "g2", at: 27 * MIN, type: "opponent-goal-scored" },
    ],
  },
  "tactical events, pauses and a substitution voided twice": {
    now: 70 * MIN,
    events: [
      lineup,
      { id: "s1", at: 0, type: "period-started" },
      { id: "sub", at: 2 * MIN, type: "substitution", outPlayerId: "a", inPlayerId: "h" },
      { id: "sw", at: 3 * MIN, type: "positions-swapped", firstPlayerId: "b", secondPlayerId: "c" },
      { id: "p", at: 4 * MIN, type: "clock-paused" },
      { id: "r", at: 6 * MIN, type: "clock-resumed" },
      { id: "g1", at: 8 * MIN, type: "goal-scored", scorer: "h" },
      { id: "v1", at: 9 * MIN, type: "void", targetId: "sub" },
      { id: "v2", at: 10 * MIN, type: "void", targetId: "v1" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
      { id: "s2", at: 30 * MIN, type: "period-started" },
      { id: "g2", at: 31 * MIN, type: "opponent-goal-scored" },
    ],
  },
  "an unknown event type in the middle of the log": {
    now: 70 * MIN,
    events: [
      lineup,
      { id: "s1", at: 0, type: "period-started" },
      mystery,
      { id: "g1", at: 5 * MIN, type: "goal-scored", scorer: "d" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ],
  },
};

function view(log: readonly RecordedEvent[], now: number) {
  const result = projectMatch(log, F7, now);
  if (!result.ok) throw new Error(`log should project: ${JSON.stringify(result.error)}`);
  const { goals, score, clock } = result.value;
  return { goals, score, state: clock.state, period: clock.period, clock };
}

describe("SCORE_EVENT_TYPES", () => {
  it("lists exactly the clock and goal types the family RPC returns", () => {
    expect([...SCORE_EVENT_TYPES].sort()).toEqual(
      ["clock-paused", "clock-resumed", "goal-scored", "opponent-goal-scored", "period-ended", "period-started"],
    );
  });
});

describe("scoreEvents", () => {
  it("keeps clock events and goals and drops everything else", () => {
    const log = recorded([
      lineup,
      { id: "b1", at: 1, type: "bench-player-added", playerId: "x" },
      { id: "s1", at: 10, type: "period-started" },
      { id: "sub", at: 20, type: "substitution", outPlayerId: "a", inPlayerId: "h" },
      { id: "g1", at: 30, type: "goal-scored", scorer: "d" },
      { id: "g2", at: 40, type: "opponent-goal-scored" },
      { id: "p", at: 50, type: "clock-paused" },
      { id: "r", at: 60, type: "clock-resumed" },
      { id: "e1", at: 70, type: "period-ended" },
      mystery,
    ]);
    expect(scoreEvents(log).map((event) => event.id)).toEqual(["s1", "g1", "g2", "p", "r", "e1"]);
  });

  it("keeps a void of a goal and a void of a void of a goal, and keeps the stored sequence", () => {
    const log = recorded([
      { id: "s1", at: 0, type: "period-started" },
      { id: "g1", at: 10, type: "goal-scored", scorer: "d" },
      { id: "v1", at: 20, type: "void", targetId: "g1" },
      { id: "v2", at: 30, type: "void", targetId: "v1" },
    ]);
    expect(scoreEvents(log)).toEqual(log);
  });

  it("drops a void of a substitution and a void of a void of a substitution", () => {
    const log = recorded([
      { id: "s1", at: 0, type: "period-started" },
      { id: "sub", at: 10, type: "substitution", outPlayerId: "a", inPlayerId: "h" },
      { id: "g1", at: 15, type: "goal-scored", scorer: "d" },
      { id: "v1", at: 20, type: "void", targetId: "sub" },
      { id: "v2", at: 30, type: "void", targetId: "v1" },
      { id: "v3", at: 40, type: "void", targetId: "g1" },
    ]);
    expect(scoreEvents(log).map((event) => event.id)).toEqual(["s1", "g1", "v3"]);
  });

  it("drops a void whose target does not exist and a void that targets itself", () => {
    const log = recorded([
      { id: "s1", at: 0, type: "period-started" },
      { id: "v1", at: 10, type: "void", targetId: "ghost" },
      { id: "v2", at: 20, type: "void", targetId: "v2" },
    ]);
    expect(scoreEvents(log).map((event) => event.id)).toEqual(["s1"]);
  });

  for (const [name, { events, now }] of Object.entries(LOGS)) {
    it(`projects the same score, goals and clock as the full log: ${name}`, () => {
      const full = recorded(events);
      const filtered = scoreEvents(full);
      expect(filtered.length).toBeLessThan(full.length);
      expect(view(filtered, now)).toEqual(view(full, now));
    });
  }

  it("still counts goals and score on a log without any lineup", () => {
    const full = recorded([
      { id: "s1", at: 0, type: "period-started" },
      { id: "g1", at: 5 * MIN, type: "goal-scored", scorer: "d" },
      { id: "g2", at: 6 * MIN, type: "goal-scored", opponentOwnGoal: true },
      { id: "g3", at: 7 * MIN, type: "opponent-goal-scored" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ]);
    const projected = view(scoreEvents(full), 70 * MIN);
    expect(projected.score).toEqual({ own: 2, opponent: 1 });
    expect(projected.goals.map((goal) => goal.scorer)).toEqual(["d", null, null]);
    expect(projected.state).toBe("ended");
  });
});
