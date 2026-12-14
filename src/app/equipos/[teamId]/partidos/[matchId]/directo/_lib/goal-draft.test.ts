import { describe, expect, test } from "vitest";

import {
  EMPTY_LATE_GOAL,
  lateGoalDraft,
  lateGoalEvent,
  lateGoalReady,
  scorerPicker,
} from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/goal-draft";

describe("scorerPicker", () => {
  test("opens and closes", () => {
    expect(scorerPicker({ open: false }, { type: "open" })).toEqual({ open: true });
    expect(scorerPicker({ open: true }, { type: "close" })).toEqual({ open: false });
  });

  test("opening twice keeps the same state", () => {
    const open = { open: true };
    expect(scorerPicker(open, { type: "open" })).toBe(open);
  });
});

describe("lateGoalDraft", () => {
  test("starts as a goal of ours, period 1, with nothing chosen", () => {
    expect(EMPTY_LATE_GOAL).toEqual({ side: "ours", scorer: null, ownGoal: false, period: 1, minute: "" });
  });

  test("choosing a scorer clears an own goal and the other way round", () => {
    let state = lateGoalDraft(EMPTY_LATE_GOAL, { type: "scorer", playerId: "a" });
    expect(state).toMatchObject({ scorer: "a", ownGoal: false });
    state = lateGoalDraft(state, { type: "own-goal" });
    expect(state).toMatchObject({ scorer: null, ownGoal: true });
    state = lateGoalDraft(state, { type: "scorer", playerId: "b" });
    expect(state).toMatchObject({ scorer: "b", ownGoal: false });
  });

  test("switching to the rival drops the scorer choice", () => {
    const state = lateGoalDraft({ ...EMPTY_LATE_GOAL, scorer: "a", minute: "5" }, { type: "side", side: "rival" });
    expect(state).toEqual({ side: "rival", scorer: null, ownGoal: false, period: 1, minute: "5" });
  });

  test("period and minute are set and reset clears all", () => {
    let state = lateGoalDraft(EMPTY_LATE_GOAL, { type: "period", period: 2 });
    state = lateGoalDraft(state, { type: "minute", text: "30" });
    expect(state).toMatchObject({ period: 2, minute: "30" });
    expect(lateGoalDraft(state, { type: "reset" })).toEqual(EMPTY_LATE_GOAL);
  });
});

describe("lateGoalReady and lateGoalEvent", () => {
  const ours = { ...EMPTY_LATE_GOAL, scorer: "a", period: 1, minute: "12" };

  test("our goal needs a scorer or an own goal, and a valid period and minute", () => {
    expect(lateGoalReady(ours, 2)).toBe(true);
    expect(lateGoalReady({ ...ours, scorer: null }, 2)).toBe(false);
    expect(lateGoalReady({ ...ours, scorer: null, ownGoal: true }, 2)).toBe(true);
    expect(lateGoalReady({ ...ours, minute: "" }, 2)).toBe(false);
    expect(lateGoalReady({ ...ours, minute: "0" }, 2)).toBe(false);
    expect(lateGoalReady({ ...ours, period: 3 }, 2)).toBe(false);
  });

  test("a rival goal needs no scorer", () => {
    expect(lateGoalReady({ ...EMPTY_LATE_GOAL, side: "rival", minute: "3" }, 2)).toBe(true);
  });

  test("builds goal-scored with the scorer and the typed minute", () => {
    expect(lateGoalEvent(ours, 2)).toEqual({ type: "goal-scored", scorer: "a", minute: { period: 1, minute: 12 } });
  });

  test("builds goal-scored as an opponent own goal without scorer", () => {
    expect(lateGoalEvent({ ...ours, scorer: null, ownGoal: true }, 2)).toEqual({
      type: "goal-scored",
      opponentOwnGoal: true,
      minute: { period: 1, minute: 12 },
    });
  });

  test("builds opponent-goal-scored for the rival", () => {
    expect(lateGoalEvent({ ...EMPTY_LATE_GOAL, side: "rival", period: 2, minute: "7" }, 2)).toEqual({
      type: "opponent-goal-scored",
      minute: { period: 2, minute: 7 },
    });
  });

  test("an incomplete draft builds nothing", () => {
    expect(lateGoalEvent(EMPTY_LATE_GOAL, 2)).toBeNull();
  });
});
