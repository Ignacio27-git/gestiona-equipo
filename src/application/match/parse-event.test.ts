import { describe, expect, it } from "vitest";

import { parseMatchEvent } from "./parse-event";

const issues = (input: unknown) => {
  const result = parseMatchEvent(input);
  return result.ok ? null : result.error.map((issue) => [issue.field, issue.code]);
};

describe("parseMatchEvent", () => {
  it.each([
    [{ id: "e1", at: 5, type: "period-started" }],
    [{ id: "e2", at: 5, type: "clock-paused" }],
    [{ id: "e3", at: 5, type: "clock-resumed" }],
    [{ id: "e4", at: 5, type: "period-ended" }],
    [{ id: "e5", at: 5, type: "lineup-set", starters: ["a", "b"], bench: ["c"] }],
    [{ id: "e6", at: 5, type: "substitution", outPlayerId: "a", inPlayerId: "c" }],
    [{ id: "e7", at: 5, type: "void", targetId: "e4" }],
    [{ id: "e8", at: 5, type: "bench-player-added", playerId: "z" }],
    [{ id: "e9", at: 5, type: "goal-scored", scorer: "a" }],
    [{ id: "e10", at: 5, type: "goal-scored", opponentOwnGoal: true, minute: { period: 1, minute: 3 } }],
    [{ id: "e11", at: 5, type: "opponent-goal-scored" }],
    [{ id: "e12", at: 5, type: "late-substitution", outPlayerId: "a", inPlayerId: "c", minute: { period: 1, minute: 8 } }],
    [{ id: "e13", at: 5, type: "void", targetId: "e12" }],
  ])("accepts the well formed event %j unchanged", (event) => {
    expect(parseMatchEvent(event)).toEqual({ ok: true, value: event });
  });

  it("drops unknown keys so only the closed shape is ever stored", () => {
    expect(parseMatchEvent({ id: "e1", at: 5, type: "period-started", sequence: 9, evil: true })).toEqual({
      ok: true,
      value: { id: "e1", at: 5, type: "period-started" },
    });
  });

  it.each([null, undefined, 3, "x", [], [{ id: "e" }]])("rejects %j as not an event", (input) => {
    expect(issues(input)).toEqual([["event", "required"]]);
  });

  it("rejects a missing, blank or oversized id", () => {
    expect(issues({ at: 1, type: "period-started" })).toEqual([["eventId", "required"]]);
    expect(issues({ id: "  ", at: 1, type: "period-started" })).toEqual([["eventId", "required"]]);
    expect(issues({ id: 4, at: 1, type: "period-started" })).toEqual([["eventId", "required"]]);
    expect(issues({ id: "x".repeat(65), at: 1, type: "period-started" })).toEqual([["eventId", "out-of-range"]]);
  });

  it("rejects an instant that is not a safe integer", () => {
    expect(issues({ id: "e", at: 1.5, type: "period-started" })).toEqual([["at", "not-integer"]]);
    expect(issues({ id: "e", at: "1", type: "period-started" })).toEqual([["at", "not-integer"]]);
    expect(issues({ id: "e", type: "period-started" })).toEqual([["at", "not-integer"]]);
    expect(issues({ id: "e", at: Number.MAX_SAFE_INTEGER + 2, type: "period-started" })).toEqual([["at", "not-integer"]]);
  });

  it("rejects an unknown or missing type", () => {
    expect(issues({ id: "e", at: 1, type: "goal" })).toEqual([["type", "unknown-kind"]]);
    expect(issues({ id: "e", at: 1 })).toEqual([["type", "unknown-kind"]]);
    expect(issues({ id: "e", at: 1, type: "constructor" })).toEqual([["type", "unknown-kind"]]);
  });

  it("collects every issue of one event", () => {
    expect(issues({ id: "", at: "x", type: "substitution" })).toEqual([
      ["eventId", "required"],
      ["at", "not-integer"],
      ["playerId", "required"],
      ["playerId", "required"],
    ]);
  });

  it("requires string player lists in a lineup", () => {
    expect(issues({ id: "e", at: 1, type: "lineup-set", starters: "a", bench: [] })).toEqual([["starters", "required"]]);
    expect(issues({ id: "e", at: 1, type: "lineup-set", starters: ["a"], bench: [3] })).toEqual([["bench", "required"]]);
    expect(issues({ id: "e", at: 1, type: "lineup-set", starters: ["a"] })).toEqual([["bench", "required"]]);
  });

  it("requires the target of a void and the player of a bench change", () => {
    expect(issues({ id: "e", at: 1, type: "void" })).toEqual([["targetId", "required"]]);
    expect(issues({ id: "e", at: 1, type: "bench-player-removed" })).toEqual([["playerId", "required"]]);
  });

  it("checks the goal fields", () => {
    expect(issues({ id: "e", at: 1, type: "goal-scored", scorer: 3 })).toEqual([["scorer", "required"]]);
    expect(issues({ id: "e", at: 1, type: "goal-scored", opponentOwnGoal: "yes" })).toEqual([["opponentOwnGoal", "not-boolean"]]);
    expect(issues({ id: "e", at: 1, type: "goal-scored", minute: { period: 1 } })).toEqual([["minute", "required"]]);
  });

  it("requires the minute and both players of a late substitution (MC1, MC9)", () => {
    const base = { id: "e", at: 1, type: "late-substitution", outPlayerId: "a", inPlayerId: "c" };
    expect(issues({ ...base, minute: { period: 1, minute: 4 } })).toBeNull();
    expect(issues(base)).toEqual([["minute", "required"]]);
    expect(issues({ ...base, minute: { period: 0, minute: 4 } })).toEqual([["minute", "required"]]);
    expect(issues({ ...base, minute: { period: 1, minute: 2.5 } })).toEqual([["minute", "required"]]);
    expect(issues({ ...base, outPlayerId: "", minute: { period: 1, minute: 4 } })).toEqual([["playerId", "required"]]);
  });

  it("drops unknown keys of a late substitution", () => {
    expect(
      parseMatchEvent({
        id: "e",
        at: 1,
        type: "late-substitution",
        outPlayerId: "a",
        inPlayerId: "c",
        minute: { period: 2, minute: 4, extra: 1 },
        sequence: 7,
      }),
    ).toEqual({
      ok: true,
      value: { id: "e", at: 1, type: "late-substitution", outPlayerId: "a", inPlayerId: "c", minute: { period: 2, minute: 4 } },
    });
  });
});
