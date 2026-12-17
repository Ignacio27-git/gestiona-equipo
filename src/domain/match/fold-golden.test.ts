import { describe, expect, it } from "vitest";
import type { MatchEvent } from "@/domain/match/events";
import { foldMatch } from "@/domain/match/fold";
import { resolveVoids } from "@/domain/match/resolve-voids";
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

/** The fold fields that existed before step 2.4 (golden: tactical work must not move any of them). */
function legacyView(events: readonly MatchEvent[], now: number) {
  const folded = foldMatch(resolveVoids(recorded(events)).events, F7, now);
  return {
    clock: folded.clock,
    periods: folded.periods,
    totalElapsedSeconds: folded.totalElapsedSeconds,
    calledUp: folded.calledUp,
    onField: folded.onField,
    players: folded.players,
    warnings: folded.warnings,
    goals: folded.goals,
    score: folded.score,
  };
}

const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: STARTERS, bench: ["h", "i"] };

// Frozen outputs of the fold before step 2.4 (1.8 substitutions, 1.9 late substitutions, 2.3 goals/voids).
const FIXTURES: Record<string, { events: MatchEvent[]; now: number }> = {
  "plain match with in-match substitutions": {
    now: 80 * MIN,
    events: [
      lineup,
      { id: "s1", at: MIN, type: "period-started" },
      { id: "sub1", at: 10 * MIN, type: "substitution", outPlayerId: "a", inPlayerId: "h" },
      { id: "p", at: 20 * MIN, type: "clock-paused" },
      { id: "r", at: 21 * MIN, type: "clock-resumed" },
      { id: "e1", at: 30 * MIN, type: "period-ended" },
      { id: "s2", at: 40 * MIN, type: "period-started" },
      { id: "sub2", at: 45 * MIN, type: "substitution", outPlayerId: "b", inPlayerId: "i" },
      { id: "sub3", at: 50 * MIN, type: "substitution", outPlayerId: "h", inPlayerId: "a" },
      { id: "sub4", at: 51 * MIN, type: "substitution", outPlayerId: "c", inPlayerId: "b" },
      { id: "e2", at: 60 * MIN, type: "period-ended" },
    ],
  },
  "goals, late substitution and voids": {
    now: 70 * MIN,
    events: [
      lineup,
      { id: "s1", at: 0, type: "period-started" },
      { id: "g1", at: 5 * MIN, type: "goal-scored", scorer: "d" },
      { id: "g2", at: 6 * MIN, type: "opponent-goal-scored" },
      { id: "g3", at: 7 * MIN, type: "goal-scored", opponentOwnGoal: true },
      { id: "v1", at: 8 * MIN, type: "void", targetId: "g3" },
      { id: "ls", at: 9 * MIN, type: "late-substitution", outPlayerId: "e", inPlayerId: "h", minute: { period: 1, minute: 4 } },
      { id: "sub", at: 12 * MIN, type: "substitution", outPlayerId: "f", inPlayerId: "i" },
      { id: "v2", at: 13 * MIN, type: "void", targetId: "sub" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ],
  },
  "odd stored logs warn and never throw": {
    now: 10 * MIN,
    events: [
      lineup,
      { id: "s1", at: 1, type: "period-started" },
      { id: "sub1", at: MIN, type: "substitution", outPlayerId: "a", inPlayerId: "b" },
      { id: "l2", at: 2 * MIN, type: "lineup-set", starters: ["a"], bench: [] },
      { id: "x", at: 3 * MIN, type: "bench-player-added", playerId: "q" },
    ],
  },
};

describe("fold golden (pre-2.4 behavior)", () => {
  it.each(Object.keys(FIXTURES))("%s", (name) => {
    const fixture = FIXTURES[name] as { events: MatchEvent[]; now: number };
    expect(legacyView(fixture.events, fixture.now)).toMatchSnapshot();
  });
});
