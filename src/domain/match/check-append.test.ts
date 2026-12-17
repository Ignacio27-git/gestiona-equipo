import { describe, expect, it } from "vitest";
import { checkAppend as checkAppendIn } from "@/domain/match/check-append";
import type { MatchEvent } from "@/domain/match/events";
import { recorded } from "@/domain/match/test-helpers";
import type { FieldError } from "@/domain/shared/field-error";
import { getFormatPreset } from "@/domain/team";

const F7 = getFormatPreset("F7");
const checkAppend = (log: Parameters<typeof checkAppendIn>[0], event: MatchEvent) => checkAppendIn(log, event, F7);

const start = (id: string, at: number): MatchEvent => ({ id, at, type: "period-started" });
const end = (id: string, at: number): MatchEvent => ({ id, at, type: "period-ended" });
const voidOf = (id: string, targetId: string, at: number): MatchEvent => ({ id, at, type: "void", targetId });
const lineup = (id: string, at: number, starters: string[], bench: string[]): MatchEvent => ({
  id,
  at,
  type: "lineup-set",
  starters,
  bench,
});
const sub = (id: string, at: number, outPlayerId: string, inPlayerId: string): MatchEvent => ({
  id,
  at,
  type: "substitution",
  outPlayerId,
  inPlayerId,
});

describe("checkAppend structure", () => {
  it("accepts a valid event on an empty log and returns it", () => {
    const event = start("e1", 100);
    expect(checkAppend([], event)).toEqual({ ok: true, value: event });
  });

  it("rejects an empty or blank event id", () => {
    expect(checkAppend([], start("", 100))).toEqual({
      ok: false,
      error: [{ field: "eventId", code: "required" }],
    });
    expect(checkAppend([], start("  ", 100)).ok).toBe(false);
  });

  it("rejects an id that is already stored with different content", () => {
    const log = recorded([start("e1", 100)]);
    expect(checkAppend(log, end("e1", 200))).toEqual({
      ok: false,
      error: [{ field: "eventId", code: "duplicate", eventId: "e1" }],
    });
  });

  it("rejects a non-integer, NaN or unsafe instant", () => {
    for (const at of [1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60]) {
      expect(checkAppend([], start("e1", at))).toEqual({
        ok: false,
        error: [{ field: "at", code: "not-integer", eventId: "e1" }],
      });
    }
    expect(checkAppend([], start("e1", 12)).ok).toBe(true);
  });

  it("reports the id and instant errors together", () => {
    const result = checkAppend([], start("", 0.5));
    expect(result).toEqual({
      ok: false,
      error: [
        { field: "eventId", code: "required" },
        { field: "at", code: "not-integer" },
      ],
    });
  });
});

describe("checkAppend players", () => {
  it("accepts a lineup of distinct players", () => {
    expect(checkAppend([], lineup("l", 0, ["a", "b"], ["c"])).ok).toBe(true);
  });

  it("rejects empty player ids in a lineup", () => {
    expect(checkAppend([], lineup("l", 0, ["a", ""], ["c"]))).toEqual({
      ok: false,
      error: [{ field: "playerId", code: "required", eventId: "l" }],
    });
  });

  it("rejects a player repeated inside or across starters and bench", () => {
    expect(checkAppend([], lineup("l", 0, ["a", "b"], ["b"]))).toEqual({
      ok: false,
      error: [{ field: "playerId", code: "duplicate", eventId: "l" }],
    });
    expect(checkAppend([], lineup("l", 0, ["a", "a"], [])).ok).toBe(false);
  });

  it("rejects empty player ids in substitutions and bench events", () => {
    expect(checkAppend([], sub("s", 5, "", "b"))).toEqual({
      ok: false,
      error: [{ field: "playerId", code: "required", eventId: "s" }],
    });
    expect(checkAppend([], sub("s", 5, "a", " ")).ok).toBe(false);
    expect(checkAppend([], { id: "b", at: 5, type: "bench-player-added", playerId: "" }).ok).toBe(false);
    expect(checkAppend([], { id: "b", at: 5, type: "bench-player-removed", playerId: "x" }).ok).toBe(true);
  });
});

describe("checkAppend lineup timing", () => {
  it("rejects a lineup after the first period start", () => {
    const log = recorded([start("s1", 100)]);
    expect(checkAppend(log, lineup("l", 200, ["a"], []))).toEqual({
      ok: false,
      error: [{ field: "eventId", code: "mismatch", eventId: "l" }],
    });
  });

  it("accepts a lineup before the first start, even when re-emitted", () => {
    const log = recorded([lineup("l1", 0, ["a"], []), start("s1", 100)]);
    expect(checkAppend(log, lineup("l2", 50, ["b"], [])).ok).toBe(true);
    expect(checkAppend(recorded([lineup("l1", 0, ["a"], [])]), lineup("l2", 50, ["b"], [])).ok).toBe(true);
  });
});

describe("checkAppend voids", () => {
  const base: MatchEvent[] = [
    lineup("l", 0, ["a"], []),
    start("s1", 10),
    sub("sub", 20, "a", "b"),
    { id: "add", at: 25, type: "bench-player-added", playerId: "z" },
    end("pe1", 30),
  ];
  const log = recorded(base);

  it("accepts a void of a voidable event", () => {
    expect(checkAppend(log, voidOf("v", "sub", 40)).ok).toBe(true);
  });

  it("rejects an empty target id", () => {
    expect(checkAppend(log, voidOf("v", "", 40))).toEqual({
      ok: false,
      error: [{ field: "targetId", code: "required", eventId: "v" }],
    });
  });

  it("rejects an unknown target", () => {
    expect(checkAppend(log, voidOf("v", "nope", 40))).toEqual({
      ok: false,
      error: [{ field: "targetId", code: "unknown-event", eventId: "nope" }],
    });
  });

  it("rejects a void of lineup, period start or bench changes", () => {
    for (const target of ["l", "s1", "add"]) {
      expect(checkAppend(log, voidOf("v", target, 40))).toEqual({
        ok: false,
        error: [{ field: "targetId", code: "not-voidable", eventId: target }],
      });
    }
  });

  it("allows undoing a period end while no later period has started", () => {
    expect(checkAppend(log, voidOf("v", "pe1", 40)).ok).toBe(true);
  });

  it("rejects undoing a period end once the next period started", () => {
    const later = recorded([...base, start("s2", 100)]);
    expect(checkAppend(later, voidOf("v", "pe1", 110))).toEqual({
      ok: false,
      error: [{ field: "targetId", code: "next-period-started", eventId: "pe1" }],
    });
  });

  it("rejects reactivating a period end through a void of the void", () => {
    const stored = recorded([...base, voidOf("v1", "pe1", 40), start("s2", 100)]);
    expect(checkAppend(stored, voidOf("v2", "v1", 110))).toEqual({
      ok: false,
      error: [{ field: "targetId", code: "next-period-started", eventId: "pe1" }],
    });
  });

  it("still allows other voids once a later period has started", () => {
    const later = recorded([...base, start("s2", 100)]);
    expect(checkAppend(later, voidOf("v", "sub", 110)).ok).toBe(true);
  });
});

describe("checkAppend goals", () => {
  const goal = (id: string, at: number, extra: object = {}): MatchEvent => ({ id, at, type: "goal-scored", ...extra }) as MatchEvent;
  const conceded = (id: string, at: number, extra: object = {}): MatchEvent =>
    ({ id, at, type: "opponent-goal-scored", ...extra }) as MatchEvent;
  const started = recorded([lineup("l", 0, ["a"], ["b"]), start("s1", 100)]);

  it("rejects a goal when the log is empty or only holds a lineup", () => {
    const expected = { ok: false, error: [{ field: "at", code: "match-not-started", eventId: "g" }] };
    expect(checkAppend([], goal("g", 50, { scorer: "a" }))).toEqual(expected);
    expect(checkAppend(recorded([lineup("l", 0, ["a"], [])]), conceded("g", 50))).toEqual(expected);
  });

  it("rejects a goal whose instant is before the first period start", () => {
    expect(checkAppend(started, goal("g", 99, { scorer: "a" }))).toEqual({
      ok: false,
      error: [{ field: "at", code: "match-not-started", eventId: "g" }],
    });
  });

  it("accepts a goal at the same instant as the start and one after it, including a guest scorer", () => {
    expect(checkAppend(started, goal("g", 100, { scorer: "a" })).ok).toBe(true);
    expect(checkAppend(started, goal("g2", 500, { scorer: "guest-9" })).ok).toBe(true);
    expect(checkAppend(started, conceded("g3", 500)).ok).toBe(true);
  });

  it("accepts an opponent own goal with no scorer", () => {
    expect(checkAppend(started, goal("g", 200, { opponentOwnGoal: true })).ok).toBe(true);
  });

  it("rejects each broken attribution", () => {
    expect(checkAppend(started, goal("g", 200, {}))).toEqual({
      ok: false,
      error: [{ field: "scorer", code: "required", eventId: "g" }],
    });
    expect(checkAppend(started, goal("g", 200, { scorer: "  " })).ok).toBe(false);
    expect(checkAppend(started, goal("g", 200, { scorer: "a", opponentOwnGoal: true }))).toEqual({
      ok: false,
      error: [{ field: "opponentOwnGoal", code: "mutually-exclusive", eventId: "g" }],
    });
    expect(checkAppend(started, goal("g", 200, { scorer: "a", opponentOwnGoal: "yes" }))).toEqual({
      ok: false,
      error: [{ field: "opponentOwnGoal", code: "not-boolean", eventId: "g" }],
    });
    expect(checkAppend(started, goal("g", 200, { scorer: "a", opponentOwnGoal: false })).ok).toBe(true);
  });

  it("rejects a malformed manual minute on either goal type", () => {
    expect(checkAppend(started, goal("g", 200, { scorer: "a", minute: { period: 1, minute: 2.5 } }))).toEqual({
      ok: false,
      error: [{ field: "minute.minute", code: "not-integer", eventId: "g" }],
    });
    expect(checkAppend(started, conceded("g", 200, { minute: { period: 0, minute: 3 } }))).toEqual({
      ok: false,
      error: [{ field: "minute.period", code: "out-of-range", min: 1, eventId: "g" }],
    });
    expect(checkAppend(started, goal("g", 200, { scorer: "a", minute: { period: 2, minute: 9 } })).ok).toBe(true);
  });

  it("collects the start error together with shape errors", () => {
    expect(checkAppend([], goal("g", 5, {}))).toEqual({
      ok: false,
      error: [
        { field: "scorer", code: "required", eventId: "g" },
        { field: "at", code: "match-not-started", eventId: "g" },
      ],
    });
  });

  it("keeps lineup and bench events unaffected by the started rule", () => {
    expect(checkAppend([], lineup("l", 0, ["a"], ["b"])).ok).toBe(true);
    expect(checkAppend([], { id: "add", at: 0, type: "bench-player-added", playerId: "z" }).ok).toBe(true);
  });
});

describe("checkAppend late substitutions", () => {
  const late = (id: string, at: number, extra: object = {}): MatchEvent =>
    ({
      id,
      at,
      type: "late-substitution",
      outPlayerId: "a",
      inPlayerId: "b",
      minute: { period: 1, minute: 8 },
      ...extra,
    }) as MatchEvent;
  const started = recorded([start("s", 100)]);

  it("accepts a valid late substitution, also after the match ended (MC1.1)", () => {
    const event = late("l1", 500);
    expect(checkAppend(started, event)).toEqual({ ok: true, value: event });
    const ended = recorded([start("s", 100), end("e", 400)]);
    expect(checkAppend(ended, late("l2", 900)).ok).toBe(true);
  });

  it("rejects a non-integer or out-of-range minute or period (MC1.2)", () => {
    expect(checkAppend(started, late("l", 500, { minute: { period: 1, minute: 0 } }))).toEqual({
      ok: false,
      error: [{ field: "minute.minute", code: "out-of-range", min: 1, eventId: "l" }],
    });
    expect(checkAppend(started, late("l", 500, { minute: { period: 1.5, minute: 3 } }))).toEqual({
      ok: false,
      error: [{ field: "minute.period", code: "not-integer", eventId: "l" }],
    });
  });

  it("requires the manual minute: absent or malformed is minute/required", () => {
    expect(checkAppend(started, late("l", 500, { minute: undefined }))).toEqual({
      ok: false,
      error: [{ field: "minute", code: "required", eventId: "l" }],
    });
    expect(checkAppend(started, late("l", 500, { minute: "7" }))).toEqual({
      ok: false,
      error: [{ field: "minute", code: "required", eventId: "l" }],
    });
  });

  it("rejects missing or blank player ids like a live substitution", () => {
    const expected = { ok: false, error: [{ field: "playerId", code: "required", eventId: "l" }] };
    expect(checkAppend(started, late("l", 500, { outPlayerId: "" }))).toEqual(expected);
    expect(checkAppend(started, late("l", 500, { inPlayerId: "  " }))).toEqual(expected);
    expect(checkAppend(started, late("l", 500, { outPlayerId: undefined }))).toEqual(expected);
  });

  it("rejects a late substitution before the first period start (N2, AD8)", () => {
    expect(checkAppend([], late("l", 50))).toEqual({
      ok: false,
      error: [{ field: "at", code: "match-not-started", eventId: "l" }],
    });
    expect(checkAppend(started, late("l", 99))).toEqual({
      ok: false,
      error: [{ field: "at", code: "match-not-started", eventId: "l" }],
    });
    expect(checkAppend(started, late("l", 100)).ok).toBe(true);
  });
});

describe("checkAppend void of a late substitution", () => {
  it("accepts a void aimed at a stored late substitution and keeps refusing non-voidable targets (N1, structural layer)", () => {
    const log = recorded([
      start("s", 100),
      { id: "l", at: 200, type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 2 } },
      lineup("lu", 0, ["a"], ["b"]),
    ]);
    expect(checkAppend(log, voidOf("v", "l", 300)).ok).toBe(true);
    expect(checkAppend(log, voidOf("v", "lu", 300))).toEqual({
      ok: false,
      error: [{ field: "targetId", code: "not-voidable", eventId: "lu" }],
    });
    expect(checkAppend(log, voidOf("v", "ghost", 300))).toEqual({
      ok: false,
      error: [{ field: "targetId", code: "unknown-event", eventId: "ghost" }],
    });
  });
});

describe("checkAppend lineup formation pair and starters cap", () => {
  const SEVEN = ["a", "b", "c", "d", "e", "f", "g"];
  const SLOTS_321 = ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"];
  const pair = (players: readonly string[], slotIds: readonly string[] = SLOTS_321) =>
    players.map((playerId, index) => ({ slotId: slotIds[index] as string, playerId }));
  const withPair = (
    starters: readonly string[],
    extra: { formationId?: string; slots?: readonly { slotId: string; playerId: string }[] },
    bench: readonly string[] = [],
  ): MatchEvent => ({ id: "l", at: 0, type: "lineup-set", starters, bench, ...extra });
  const errorsOf = (event: MatchEvent): FieldError[] => {
    const result = checkAppend([], event);
    if (result.ok) throw new Error("expected rejection");
    return result.error;
  };

  it("rejects a partial pair in both directions (S3, S4)", () => {
    expect(errorsOf(withPair(["a"], { formationId: "f7-3-2-1" }))).toEqual([{ field: "slots", code: "required", eventId: "l" }]);
    expect(errorsOf(withPair(["a"], { slots: pair(["a"]) }))).toEqual([{ field: "formationId", code: "required", eventId: "l" }]);
  });

  it("accepts an empty pair with no starters (S5)", () => {
    expect(checkAppend([], withPair([], { formationId: "f7-3-2-1", slots: [] })).ok).toBe(true);
  });

  it("rejects a formation of another player count (S6) and an unknown formation id", () => {
    expect(errorsOf(withPair(["a"], { formationId: "f8-3-3-1", slots: pair(["a"]) }))).toEqual([
      { field: "formationId", code: "unknown-formation", eventId: "l" },
    ]);
    expect(errorsOf(withPair(["a"], { formationId: "nope", slots: pair(["a"]) }))).toEqual([
      { field: "formationId", code: "unknown-formation", eventId: "l" },
    ]);
  });

  it("rejects a slot id that is not in the formation (S7)", () => {
    expect(errorsOf(withPair(["a"], { formationId: "f7-3-2-1", slots: [{ slotId: "xyz", playerId: "a" }] }))).toEqual([
      { field: "slots.slotId", code: "unknown-slot", eventId: "l", index: 0 },
    ]);
  });

  it("rejects a repeated slot or a repeated player (S8)", () => {
    const sameSlot = withPair(["a", "b"], {
      formationId: "f7-3-2-1",
      slots: [
        { slotId: "gk", playerId: "a" },
        { slotId: "gk", playerId: "b" },
      ],
    });
    expect(errorsOf(sameSlot)).toEqual([{ field: "slots.slotId", code: "duplicate", eventId: "l", index: 1 }]);
    const samePlayer = withPair(["a"], {
      formationId: "f7-3-2-1",
      slots: [
        { slotId: "gk", playerId: "a" },
        { slotId: "def-1", playerId: "a" },
      ],
    });
    expect(errorsOf(samePlayer)).toContainEqual({ field: "slots.playerId", code: "duplicate", eventId: "l", index: 1 });
  });

  it("rejects a slot player that is not a starter (S9) and a starter without a slot (S9b)", () => {
    expect(errorsOf(withPair(["a"], { formationId: "f7-3-2-1", slots: pair(["z"]) }))).toEqual([
      { field: "slots", code: "mismatch", eventId: "l" },
    ]);
    expect(errorsOf(withPair(["a", "b"], { formationId: "f7-3-2-1", slots: pair(["a"]) }))).toEqual([
      { field: "slots", code: "mismatch", eventId: "l" },
    ]);
  });

  it("rejects more starters than slots even with a pair (S10)", () => {
    const eight = [...SEVEN, "h"];
    expect(errorsOf(withPair(eight, { formationId: "f7-3-2-1", slots: pair(SEVEN) }))).toContainEqual({
      field: "starters",
      code: "out-of-range",
      max: 7,
      eventId: "l",
    });
  });

  it("accepts fewer starters than slots when they match the slot entries (S11)", () => {
    const five = SEVEN.slice(0, 5);
    expect(checkAppend([], withPair(five, { formationId: "f7-3-2-1", slots: pair(five) })).ok).toBe(true);
  });

  it("accepts a valid full pair unchanged (S12)", () => {
    const event = withPair(SEVEN, { formationId: "f7-3-2-1", slots: pair(SEVEN) }, ["x"]);
    expect(checkAppend([], event)).toEqual({ ok: true, value: event });
  });

  it("applies the starters cap to a new legacy-shaped lineup (S13)", () => {
    expect(errorsOf(lineup("l", 0, [...SEVEN, "h"], []))).toEqual([{ field: "starters", code: "out-of-range", max: 7, eventId: "l" }]);
  });

  it("accepts a legacy-shaped lineup with N or fewer starters (S13b)", () => {
    expect(checkAppend([], lineup("l", 0, SEVEN, ["x"])).ok).toBe(true);
    expect(checkAppend([], lineup("l", 0, ["a"], [])).ok).toBe(true);
  });

  it("never re-validates a stored legacy lineup with more starters than N (S13c)", () => {
    const stored = recorded([lineup("old", 0, [...SEVEN, "h", "i"], [])]);
    expect(checkAppend(stored, start("s1", 10)).ok).toBe(true);
  });
});

describe("checkAppend tactical events", () => {
  const started = recorded([start("s1", 100)]);
  const formationChanged = (slots: { slotId: string; playerId: string }[], formationId = "f7-2-3-1", at = 200): MatchEvent => ({
    id: "t",
    at,
    type: "formation-changed",
    formationId,
    slots,
  });
  const swap = (first: string, second: string, at = 200): MatchEvent => ({
    id: "t",
    at,
    type: "positions-swapped",
    firstPlayerId: first,
    secondPlayerId: second,
  });
  const move = (playerId: string, slotId: string, at = 200): MatchEvent => ({ id: "t", at, type: "player-moved", playerId, slotId });
  const errorsOf = (log: Parameters<typeof checkAppend>[0], event: MatchEvent): FieldError[] => {
    const result = checkAppend(log, event);
    if (result.ok) throw new Error("expected rejection");
    return result.error;
  };

  it("accepts a valid formation change, swap and move after kickoff", () => {
    const fc = formationChanged([
      { slotId: "gk", playerId: "a" },
      { slotId: "def-1", playerId: "b" },
    ]);
    expect(checkAppend(started, fc)).toEqual({ ok: true, value: fc });
    expect(checkAppend(started, swap("a", "b")).ok).toBe(true);
    expect(checkAppend(started, move("a", "fwd-1")).ok).toBe(true);
  });

  it("rejects a tactical event with no stored period start at or before its instant (match-not-started)", () => {
    for (const event of [swap("a", "b"), move("a", "fwd-1"), formationChanged([])]) {
      expect(errorsOf([], event)).toEqual([{ field: "at", code: "match-not-started", eventId: "t" }]);
      expect(errorsOf(started, { ...event, at: 99 })).toEqual([{ field: "at", code: "match-not-started", eventId: "t" }]);
    }
    expect(checkAppend(started, swap("a", "b", 100)).ok).toBe(true);
  });

  it("rejects a formation not in the catalog of the format (S6)", () => {
    expect(errorsOf(started, formationChanged([], "f8-3-3-1"))).toEqual([{ field: "formationId", code: "unknown-formation", eventId: "t" }]);
    expect(errorsOf(started, formationChanged([], "nope"))).toEqual([{ field: "formationId", code: "unknown-formation", eventId: "t" }]);
  });

  it("rejects bad slot entries of a formation change with the lineup helper rules", () => {
    expect(errorsOf(started, formationChanged([{ slotId: "xyz", playerId: "a" }]))).toEqual([
      { field: "slots.slotId", code: "unknown-slot", eventId: "t", index: 0 },
    ]);
    expect(
      errorsOf(started, formationChanged([{ slotId: "gk", playerId: "a" }, { slotId: "gk", playerId: "b" }])),
    ).toEqual([{ field: "slots.slotId", code: "duplicate", eventId: "t", index: 1 }]);
    expect(
      errorsOf(started, formationChanged([{ slotId: "gk", playerId: "a" }, { slotId: "def-1", playerId: "a" }])),
    ).toEqual([{ field: "slots.playerId", code: "duplicate", eventId: "t", index: 1 }]);
  });

  it("rejects a formation change without a slots array or with blank player ids", () => {
    const missing = { id: "t", at: 200, type: "formation-changed", formationId: "f7-2-3-1" } as unknown as MatchEvent;
    expect(errorsOf(started, missing)).toEqual([{ field: "slots", code: "required", eventId: "t" }]);
    expect(errorsOf(started, formationChanged([{ slotId: "gk", playerId: " " }]))).toEqual([
      { field: "playerId", code: "required", eventId: "t" },
    ]);
  });

  it("rejects a swap of a player with itself and blank ids (S7)", () => {
    expect(errorsOf(started, swap("a", "a"))).toEqual([{ field: "playerId", code: "duplicate", eventId: "t" }]);
    expect(errorsOf(started, swap("a", ""))).toEqual([{ field: "playerId", code: "required", eventId: "t" }]);
    expect(errorsOf(started, swap(" ", "b"))).toEqual([{ field: "playerId", code: "required", eventId: "t" }]);
  });

  it("accepts a swap of any two distinct players without checking who is on the field (D-10)", () => {
    expect(checkAppend(started, swap("gk-player", "bench-player")).ok).toBe(true);
  });

  it("rejects a move to a slot unknown to the format and blank ids", () => {
    expect(errorsOf(started, move("a", "xyz"))).toEqual([{ field: "slotId", code: "unknown-slot", eventId: "t" }]);
    expect(errorsOf(started, move("a", ""))).toEqual([{ field: "slotId", code: "required", eventId: "t" }]);
    expect(errorsOf(started, move("", "fwd-1"))).toEqual([{ field: "playerId", code: "required", eventId: "t" }]);
  });

  it("never re-validates stored tactical events", () => {
    const stored = recorded([
      start("s1", 100),
      { ...swap("a", "a"), id: "x1" },
      { ...move("a", "xyz"), id: "x2" },
    ]);
    expect(checkAppend(stored, { id: "n", at: 300, type: "clock-paused" }).ok).toBe(true);
  });

  it("allows a void aimed at a tactical event", () => {
    const log = recorded([start("s1", 100), { ...swap("a", "b"), id: "t" }]);
    expect(checkAppend(log, voidOf("v", "t", 300)).ok).toBe(true);
  });
});
