import { describe, expect, it } from "vitest";
import * as match from "@/domain/match";
import type { GoalEntry, GoalMinute, GoalSide, MatchEvent, MatchProjection, MatchWarning, Score } from "@/domain/match";
import { getFormatPreset } from "@/domain/team";

describe("match public entry", () => {
  it("exports exactly the public runtime surface", () => {
    expect(Object.keys(match).sort()).toEqual([
      "COMPETITION_MAX_LENGTH",
      "CORRECTABLE_TYPES",
      "MATCH_EVENT_TYPES",
      "OWED_RULE",
      "ROUND_BOUNDS",
      "SCORE_EVENT_TYPES",
      "VOIDABLE_TYPES",
      "aggregateSeason",
      "assertNever",
      "checkAppend",
      "createMatch",
      "fairShareSeconds",
      "floorMinutes",
      "isOwed",
      "isVoidable",
      "orderByLeastPlayed",
      "projectMatch",
      "sameEventContent",
      "scoreEvents",
      "splitCalendar",
      "validateLocalDate",
      "validateLocalTime",
    ]);
  });

  it("keeps the internals private", () => {
    for (const internal of ["resolveVoids", "canonicalOrder", "foldMatch", "validateLog", "lockedPeriodEnd", "recorded"]) {
      expect(match).not.toHaveProperty(internal);
    }
  });

  it("exposes the voidable types and the minute helpers with their documented values", () => {
    expect(match.VOIDABLE_TYPES).toEqual([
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
    ]);
    expect(match.floorMinutes(119)).toBe(1);
    expect(match.fairShareSeconds(1200, 7, 10)).toBe(840);
    expect(match.orderByLeastPlayed([{ seconds: 9 }, { seconds: 2 }])).toEqual([{ seconds: 2 }, { seconds: 9 }]);
  });

  it("works end to end: validate an append, then project the log", () => {
    const first: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: [] };
    const checked = match.checkAppend([], first, getFormatPreset("F7"));
    expect(checked).toEqual({ ok: true, value: first });
    const projected = match.projectMatch([{ ...first, sequence: 1 }], getFormatPreset("F7"), 0);
    if (!projected.ok) throw new Error("expected ok");
    const projection: MatchProjection = projected.value;
    const warnings: readonly MatchWarning[] = projection.warnings;
    expect(projection.calledUp).toEqual(["a"]);
    expect(warnings).toEqual([{ code: "starters-count", eventId: "l", expected: 7, actual: 1 }]);
  });

  it("exposes the goal types and projects a score through the public entry", () => {
    const events: MatchEvent[] = [
      { id: "s", at: 0, type: "period-started" },
      { id: "g", at: 90_000, type: "goal-scored", scorer: "a", minute: { period: 1, minute: 5 } satisfies GoalMinute },
    ];
    const log = events.map((event, index) => ({ ...event, sequence: index + 1 }));
    const projected = match.projectMatch(log, getFormatPreset("F7"), 100_000);
    if (!projected.ok) throw new Error("expected ok");
    const score: Score = projected.value.score;
    const side: GoalSide = "own";
    const goals: readonly GoalEntry[] = projected.value.goals;
    expect(score).toEqual({ own: 1, opponent: 0 });
    expect(goals).toEqual([
      { eventId: "g", side, scorer: "a", opponentOwnGoal: false, period: 1, minute: 5, minuteSource: "manual" },
    ]);
  });
});
