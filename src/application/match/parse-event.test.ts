import { describe, expect, it } from "vitest";

import { MATCH_EVENT_TYPES } from "@/domain/match";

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

  describe("lineup formation pair", () => {
    const lineup = { id: "l", at: 5, type: "lineup-set", starters: ["a", "b"], bench: ["c"] };
    const slots = [
      { slotId: "gk", playerId: "a" },
      { slotId: "def-1", playerId: "b" },
    ];

    it("keeps formationId and slots in order and values, and survives a second parse (S14)", () => {
      const event = { ...lineup, formationId: "f7-3-2-1", slots };
      const first = parseMatchEvent(event);
      expect(first).toEqual({ ok: true, value: event });
      if (!first.ok) throw new Error("expected ok");
      expect(parseMatchEvent(JSON.parse(JSON.stringify(first.value)))).toEqual(first);
    });

    it("adds no pair keys to a legacy-shaped event (S15)", () => {
      const parsed = parseMatchEvent(lineup);
      expect(parsed).toEqual({ ok: true, value: lineup });
      if (parsed.ok) expect(Object.keys(parsed.value)).not.toContain("formationId");
      if (parsed.ok) expect(Object.keys(parsed.value)).not.toContain("slots");
    });

    it("drops stray keys inside a slot entry", () => {
      const parsed = parseMatchEvent({ ...lineup, formationId: "f7-3-2-1", slots: [{ slotId: "gk", playerId: "a", evil: 1 }] });
      expect(parsed).toEqual({ ok: true, value: { ...lineup, formationId: "f7-3-2-1", slots: [{ slotId: "gk", playerId: "a" }] } });
    });

    it("rejects a half pair with an error on the missing field (S15b)", () => {
      expect(issues({ ...lineup, formationId: "f7-3-2-1" })).toEqual([["slots", "required"]]);
      expect(issues({ ...lineup, slots })).toEqual([["formationId", "required"]]);
    });

    it("rejects a malformed pair (S15b)", () => {
      expect(issues({ ...lineup, formationId: " ", slots })).toEqual([["formationId", "required"]]);
      expect(issues({ ...lineup, formationId: 4, slots })).toEqual([["formationId", "required"]]);
      expect(issues({ ...lineup, formationId: "f7-3-2-1", slots: "gk" })).toEqual([["slots", "required"]]);
      expect(issues({ ...lineup, formationId: "f7-3-2-1", slots: [{ slotId: 3, playerId: "a" }] })).toEqual([["slots", "required"]]);
      expect(issues({ ...lineup, formationId: "f7-3-2-1", slots: [{ slotId: "gk", playerId: "" }] })).toEqual([["slots", "required"]]);
      expect(issues({ ...lineup, formationId: "f7-3-2-1", slots: [null] })).toEqual([["slots", "required"]]);
    });
  });

  describe("tactical events", () => {
    const slots = [
      { slotId: "gk", playerId: "a" },
      { slotId: "def-1", playerId: "b" },
    ];
    it.each([
      [{ id: "t1", at: 5, type: "formation-changed", formationId: "f7-2-3-1", slots }],
      [{ id: "t2", at: 5, type: "positions-swapped", firstPlayerId: "a", secondPlayerId: "b" }],
      [{ id: "t3", at: 5, type: "player-moved", playerId: "a", slotId: "def-1" }],
    ])("round-trips %j unchanged (S1)", (event) => {
      const first = parseMatchEvent(event);
      expect(first).toEqual({ ok: true, value: event });
      if (!first.ok) throw new Error("expected ok");
      expect(parseMatchEvent(JSON.parse(JSON.stringify(first.value)))).toEqual(first);
    });

    it("drops stray keys, also inside slot entries", () => {
      expect(
        parseMatchEvent({ id: "t", at: 1, type: "formation-changed", formationId: "f", slots: [{ slotId: "gk", playerId: "a", evil: 1 }], sequence: 3 }),
      ).toEqual({ ok: true, value: { id: "t", at: 1, type: "formation-changed", formationId: "f", slots: [{ slotId: "gk", playerId: "a" }] } });
      expect(parseMatchEvent({ id: "t", at: 1, type: "positions-swapped", firstPlayerId: "a", secondPlayerId: "b", x: 1 })).toEqual({
        ok: true,
        value: { id: "t", at: 1, type: "positions-swapped", firstPlayerId: "a", secondPlayerId: "b" },
      });
    });

    it("requires every field of a formation change (S2)", () => {
      const base = { id: "t", at: 1, type: "formation-changed" };
      expect(issues(base)).toEqual([
        ["formationId", "required"],
        ["slots", "required"],
      ]);
      expect(issues({ ...base, formationId: "f" })).toEqual([["slots", "required"]]);
      expect(issues({ ...base, slots })).toEqual([["formationId", "required"]]);
      expect(issues({ ...base, formationId: " ", slots })).toEqual([["formationId", "required"]]);
      expect(issues({ ...base, formationId: "f", slots: [{ slotId: 1, playerId: "a" }] })).toEqual([["slots", "required"]]);
      expect(issues({ ...base, formationId: "f", slots: "gk" })).toEqual([["slots", "required"]]);
    });

    it("requires both players of a swap and the player and slot of a move (S2)", () => {
      expect(issues({ id: "t", at: 1, type: "positions-swapped", firstPlayerId: "a" })).toEqual([["playerId", "required"]]);
      expect(issues({ id: "t", at: 1, type: "positions-swapped" })).toEqual([
        ["playerId", "required"],
        ["playerId", "required"],
      ]);
      expect(issues({ id: "t", at: 1, type: "player-moved", playerId: "a" })).toEqual([["slotId", "required"]]);
      expect(issues({ id: "t", at: 1, type: "player-moved", slotId: "gk" })).toEqual([["playerId", "required"]]);
      expect(issues({ id: "t", at: 1, type: "player-moved", playerId: "a", slotId: "" })).toEqual([["slotId", "required"]]);
    });
  });

  it("recognises exactly the domain event types and rejects anything else (S3)", () => {
    for (const type of MATCH_EVENT_TYPES) expect(issues({ id: "e", at: 1, type }) ?? []).not.toContainEqual(["type", "unknown-kind"]);
    expect(issues({ id: "e", at: 1, type: "formation-change" })).toEqual([["type", "unknown-kind"]]);
  });
});
