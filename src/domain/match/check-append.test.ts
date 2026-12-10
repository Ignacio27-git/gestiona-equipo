import { describe, expect, it } from "vitest";
import { checkAppend } from "@/domain/match/check-append";
import type { MatchEvent } from "@/domain/match/events";
import { recorded } from "@/domain/match/test-helpers";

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
