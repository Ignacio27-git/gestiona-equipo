import { describe, expect, it } from "vitest";
import type { MatchEvent } from "@/domain/match/events";
import {
  checkGoal,
  checkGoalAttribution,
  checkGoalMinute,
  derivedMinute,
  isValidGoalMinute,
} from "@/domain/match/goals";

const ID = "g1";

describe("derivedMinute", () => {
  it("is minute 1 for the first minute of play", () => {
    expect(derivedMinute(0)).toBe(1);
    expect(derivedMinute(59_999)).toBe(1);
  });

  it("moves to minute 2 exactly at 60 seconds", () => {
    expect(derivedMinute(60_000)).toBe(2);
    expect(derivedMinute(660_000)).toBe(12);
  });

  it("is not capped at the period length: 25:00 is minute 26 and stoppage keeps growing", () => {
    expect(derivedMinute(1_500_000)).toBe(26);
    expect(derivedMinute(1_570_000)).toBe(27);
  });
});

describe("isValidGoalMinute", () => {
  it("accepts a positive-integer period and minute", () => {
    expect(isValidGoalMinute({ period: 1, minute: 1 })).toBe(true);
    expect(isValidGoalMinute({ period: 3, minute: 40 })).toBe(true);
  });

  it("rejects non-integers, values below 1, missing fields and non-objects", () => {
    expect(isValidGoalMinute({ period: 1, minute: 2.5 })).toBe(false);
    expect(isValidGoalMinute({ period: 0, minute: 5 })).toBe(false);
    expect(isValidGoalMinute({ period: 1, minute: 0 })).toBe(false);
    expect(isValidGoalMinute({ period: -1, minute: 3 })).toBe(false);
    expect(isValidGoalMinute({ period: 1 })).toBe(false);
    expect(isValidGoalMinute({ period: "1", minute: 3 })).toBe(false);
    expect(isValidGoalMinute(null)).toBe(false);
    expect(isValidGoalMinute(undefined)).toBe(false);
    expect(isValidGoalMinute("1:3")).toBe(false);
    expect(isValidGoalMinute([1, 3])).toBe(false);
  });
});

describe("checkGoalAttribution", () => {
  it("accepts a scorer alone, with or without a false flag", () => {
    expect(checkGoalAttribution({ scorer: "p1" }, ID)).toEqual([]);
    expect(checkGoalAttribution({ scorer: "p1", opponentOwnGoal: false }, ID)).toEqual([]);
  });

  it("accepts an opponent own goal without a scorer", () => {
    expect(checkGoalAttribution({ opponentOwnGoal: true }, ID)).toEqual([]);
  });

  it("rejects both a scorer and an opponent own goal", () => {
    expect(checkGoalAttribution({ scorer: "p1", opponentOwnGoal: true }, ID)).toEqual([
      { field: "opponentOwnGoal", code: "mutually-exclusive", eventId: ID },
    ]);
  });

  it("rejects neither, including a false flag with no scorer", () => {
    const required = [{ field: "scorer", code: "required", eventId: ID }];
    expect(checkGoalAttribution({}, ID)).toEqual(required);
    expect(checkGoalAttribution({ opponentOwnGoal: false }, ID)).toEqual(required);
  });

  it("rejects a blank or non-string scorer", () => {
    const required = [{ field: "scorer", code: "required", eventId: ID }];
    expect(checkGoalAttribution({ scorer: "" }, ID)).toEqual(required);
    expect(checkGoalAttribution({ scorer: "   " }, ID)).toEqual(required);
    expect(checkGoalAttribution({ scorer: 7 }, ID)).toEqual(required);
    expect(checkGoalAttribution({ scorer: null }, ID)).toEqual(required);
  });

  it("rejects a non-boolean flag", () => {
    const notBoolean = [{ field: "opponentOwnGoal", code: "not-boolean", eventId: ID }];
    expect(checkGoalAttribution({ scorer: "p1", opponentOwnGoal: "yes" }, ID)).toEqual(notBoolean);
    expect(checkGoalAttribution({ opponentOwnGoal: 1 }, ID)).toEqual(notBoolean);
  });
});

describe("checkGoalMinute", () => {
  it("accepts an absent minute and a valid one", () => {
    expect(checkGoalMinute(undefined, ID)).toEqual([]);
    expect(checkGoalMinute({ period: 2, minute: 7 }, ID)).toEqual([]);
  });

  it("requires an object when present", () => {
    const required = [{ field: "minute", code: "required", eventId: ID }];
    expect(checkGoalMinute(null, ID)).toEqual(required);
    expect(checkGoalMinute("3", ID)).toEqual(required);
    expect(checkGoalMinute([1, 2], ID)).toEqual(required);
  });

  it("rejects a non-integer period or minute on its own path", () => {
    expect(checkGoalMinute({ period: 1.5, minute: 2 }, ID)).toEqual([
      { field: "minute.period", code: "not-integer", eventId: ID },
    ]);
    expect(checkGoalMinute({ period: 1, minute: "2" }, ID)).toEqual([
      { field: "minute.minute", code: "not-integer", eventId: ID },
    ]);
    expect(checkGoalMinute({}, ID)).toEqual([
      { field: "minute.period", code: "not-integer", eventId: ID },
      { field: "minute.minute", code: "not-integer", eventId: ID },
    ]);
  });

  it("rejects values below 1 as out of range with min 1", () => {
    expect(checkGoalMinute({ period: 0, minute: 5 }, ID)).toEqual([
      { field: "minute.period", code: "out-of-range", min: 1, eventId: ID },
    ]);
    expect(checkGoalMinute({ period: 1, minute: -3 }, ID)).toEqual([
      { field: "minute.minute", code: "out-of-range", min: 1, eventId: ID },
    ]);
  });
});

describe("checkGoal", () => {
  const goal = (extra: object): MatchEvent => ({ id: ID, at: 0, type: "goal-scored", ...extra }) as MatchEvent;
  const opponent = (extra: object): MatchEvent => ({ id: ID, at: 0, type: "opponent-goal-scored", ...extra }) as MatchEvent;

  it("composes attribution and minute errors for our goals", () => {
    expect(checkGoal(goal({ scorer: "p1", minute: { period: 1, minute: 3 } }), ID)).toEqual([]);
    expect(checkGoal(goal({ minute: { period: 0, minute: 3 } }), ID)).toEqual([
      { field: "scorer", code: "required", eventId: ID },
      { field: "minute.period", code: "out-of-range", min: 1, eventId: ID },
    ]);
  });

  it("checks only the minute for an opponent goal and ignores stray scorer fields", () => {
    expect(checkGoal(opponent({}), ID)).toEqual([]);
    expect(checkGoal(opponent({ scorer: "", opponentOwnGoal: "x" }), ID)).toEqual([]);
    expect(checkGoal(opponent({ minute: { period: 1, minute: 0 } }), ID)).toEqual([
      { field: "minute.minute", code: "out-of-range", min: 1, eventId: ID },
    ]);
  });

  it("reports nothing for events that are not goals", () => {
    expect(checkGoal({ id: ID, at: 0, type: "period-started" }, ID)).toEqual([]);
  });
});

describe("checkGoalMinute required flag", () => {
  it("treats an absent minute as required only when asked to", () => {
    expect(checkGoalMinute(undefined, "e")).toEqual([]);
    expect(checkGoalMinute(undefined, "e", { required: true })).toEqual([{ field: "minute", code: "required", eventId: "e" }]);
    expect(checkGoalMinute({ period: 1, minute: 3 }, "e", { required: true })).toEqual([]);
  });
});
