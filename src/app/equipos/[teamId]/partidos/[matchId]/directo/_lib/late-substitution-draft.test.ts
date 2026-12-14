import { describe, expect, test } from "vitest";

import {
  EMPTY_LATE_SUBSTITUTION,
  lateSubstitutionDraft,
  lateSubstitutionEvent,
  lateSubstitutionReady,
  parseMinute,
} from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/late-substitution-draft";

describe("parseMinute", () => {
  test.each([
    ["1", 1],
    [" 12 ", 12],
    ["30", 30],
  ])("%j is the whole minute %i", (text, minute) => {
    expect(parseMinute(text)).toBe(minute);
  });

  test.each([[""], ["0"], ["-3"], ["2.5"], ["abc"], ["1e2"], ["99999999999999999999"]])("%j is not a minute", (text) => {
    expect(parseMinute(text)).toBeNull();
  });
});

describe("lateSubstitutionDraft", () => {
  test("starts empty in period 1", () => {
    expect(EMPTY_LATE_SUBSTITUTION).toEqual({ out: null, in: null, period: 1, minute: "" });
  });

  test("each field is set independently", () => {
    let state = lateSubstitutionDraft(EMPTY_LATE_SUBSTITUTION, { type: "out", playerId: "a" });
    state = lateSubstitutionDraft(state, { type: "in", playerId: "b" });
    state = lateSubstitutionDraft(state, { type: "period", period: 2 });
    state = lateSubstitutionDraft(state, { type: "minute", text: "11" });
    expect(state).toEqual({ out: "a", in: "b", period: 2, minute: "11" });
  });

  test("an empty choice clears the player", () => {
    const state = lateSubstitutionDraft({ ...EMPTY_LATE_SUBSTITUTION, out: "a" }, { type: "out", playerId: null });
    expect(state.out).toBeNull();
  });

  test("reset forgets everything", () => {
    expect(lateSubstitutionDraft({ out: "a", in: "b", period: 2, minute: "4" }, { type: "reset" })).toEqual(EMPTY_LATE_SUBSTITUTION);
  });
});

describe("lateSubstitutionReady", () => {
  const full = { out: "a", in: "b", period: 1, minute: "10" };

  test("a full, valid draft is ready", () => {
    expect(lateSubstitutionReady(full, 2)).toBe(true);
  });

  test.each([
    ["no player out", { ...full, out: null }],
    ["no player in", { ...full, in: null }],
    ["the same player in and out", { ...full, in: "a" }],
    ["no minute", { ...full, minute: "" }],
    ["minute 0", { ...full, minute: "0" }],
    ["a period beyond the format", { ...full, period: 3 }],
    ["period 0", { ...full, period: 0 }],
  ])("%s is not ready", (_name, draft) => {
    expect(lateSubstitutionReady(draft, 2)).toBe(false);
  });
});

describe("lateSubstitutionEvent", () => {
  test("builds the late-substitution body with the typed minute", () => {
    expect(lateSubstitutionEvent({ out: "a", in: "b", period: 2, minute: "11" }, 2)).toEqual({
      type: "late-substitution",
      outPlayerId: "a",
      inPlayerId: "b",
      minute: { period: 2, minute: 11 },
    });
  });

  test("an incomplete draft builds nothing", () => {
    expect(lateSubstitutionEvent(EMPTY_LATE_SUBSTITUTION, 2)).toBeNull();
  });
});
