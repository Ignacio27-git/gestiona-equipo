import { describe, expect, it } from "vitest";
import type { LineupSlot } from "@/domain/formation";
import type { MatchEvent } from "@/domain/match/events";
import { foldMatch } from "@/domain/match/fold";
import { resolveVoids } from "@/domain/match/resolve-voids";
import { recorded } from "@/domain/match/test-helpers";
import type { MatchFormat } from "@/domain/team";

const F7: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};
const MIN = 60_000;
const STARTERS = ["a", "b", "c", "d", "e", "f", "g"];
const SLOT_IDS = ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"];
const seat = (players: readonly string[], slotIds: readonly string[] = SLOT_IDS): LineupSlot[] =>
  players.map((playerId, index) => ({ slotId: slotIds[index] as string, playerId }));
const placed = (layout: { slots: readonly LineupSlot[] } | null) => Object.fromEntries((layout?.slots ?? []).map((s) => [s.slotId, s.playerId]));

function run(events: readonly MatchEvent[], now: number, format: MatchFormat = F7) {
  return foldMatch(resolveVoids(recorded(events)).events, format, now);
}

const lineup: MatchEvent = {
  id: "l",
  at: 0,
  type: "lineup-set",
  starters: STARTERS,
  bench: ["h", "i"],
  formationId: "f7-3-2-1",
  slots: seat(STARTERS),
};
const legacyLineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: STARTERS, bench: ["h", "i"] };
const start = (id: string, at: number): MatchEvent => ({ id, at, type: "period-started" });
const swap = (id: string, at: number, first: string, second: string): MatchEvent => ({
  id,
  at,
  type: "positions-swapped",
  firstPlayerId: first,
  secondPlayerId: second,
});
const move = (id: string, at: number, playerId: string, slotId: string): MatchEvent => ({ id, at, type: "player-moved", playerId, slotId });
const sub = (id: string, at: number, outPlayerId: string, inPlayerId: string): MatchEvent => ({
  id,
  at,
  type: "substitution",
  outPlayerId,
  inPlayerId,
});
const formation = (id: string, at: number, formationId: string, slots: LineupSlot[]): MatchEvent => ({
  id,
  at,
  type: "formation-changed",
  formationId,
  slots,
});
const codes = (result: ReturnType<typeof run>) => result.warnings.map((w) => w.code);

describe("fold of tactical events", () => {
  it("applies a swap to the layout and never advances the clock or minutes (S19, S12)", () => {
    const result = run([lineup, start("s", 0), swap("t", 5 * MIN, "a", "c")], 10 * MIN);
    expect(placed(result.layout)).toMatchObject({ gk: "c", "def-2": "a" });
    expect(result.warnings).toEqual([]);
  });

  it("gives identical players, score, clock and on-field set with and without tactical events (S12)", () => {
    const base: MatchEvent[] = [
      lineup,
      start("s", 0),
      sub("u", 8 * MIN, "b", "h"),
      { id: "g", at: 9 * MIN, type: "goal-scored", scorer: "d" },
      { id: "p", at: 12 * MIN, type: "clock-paused" },
      { id: "r", at: 13 * MIN, type: "clock-resumed" },
      { id: "e", at: 25 * MIN, type: "period-ended" },
    ];
    const tactical: MatchEvent[] = [
      swap("t1", 2 * MIN, "a", "b"),
      formation("t2", 3 * MIN, "f7-2-3-1", seat(["b", "a", "c", "d", "e", "f", "g"], ["gk", "def-1", "def-2", "mid-1", "mid-2", "mid-3", "fwd-1"])),
      swap("t3", 14 * MIN, "c", "d"),
      move("t4", 15 * MIN, "zz", "fwd-1"),
    ];
    const merged = [...base, ...tactical];
    const without = run(base, 60 * MIN);
    const withTactics = run(merged, 60 * MIN);
    for (const key of ["players", "score", "clock", "periods", "totalElapsedSeconds", "onField", "goals", "calledUp"] as const) {
      expect(withTactics[key]).toEqual(without[key]);
    }
  });

  it("warns and ignores a swap whose player is not on the field, without throwing (S13)", () => {
    const result = run([lineup, start("s", 0), swap("t", MIN, "a", "h")], 2 * MIN);
    expect(result.warnings).toEqual([{ code: "tactic-ignored", eventId: "t", reason: "not-on-field" }]);
    expect(placed(result.layout)).toEqual(placed(run([lineup, start("s", 0)], 2 * MIN).layout));
  });

  it("warns each reason: not-started, no-layout, unknown-formation, slots-mismatch, slot-unavailable", () => {
    const before = run([lineup, swap("t", 0, "a", "b")], 0);
    expect(before.warnings).toEqual([{ code: "tactic-ignored", eventId: "t", reason: "not-started" }]);
    const legacy = run([legacyLineup, start("s", 0), swap("t", MIN, "a", "b")], 2 * MIN);
    expect(legacy.warnings).toEqual([{ code: "tactic-ignored", eventId: "t", reason: "no-layout" }]);
    const reasons = (events: MatchEvent[]) =>
      run(events, 2 * MIN).warnings.flatMap((w) => (w.code === "tactic-ignored" ? [w.reason] : []));
    expect(reasons([lineup, start("s", 0), formation("t", MIN, "f8-3-3-1", seat(STARTERS))])).toEqual(["unknown-formation"]);
    expect(reasons([lineup, start("s", 0), formation("t", MIN, "f7-2-3-1", seat(STARTERS.slice(0, 6)))])).toEqual(["slots-mismatch"]);
    expect(reasons([lineup, start("s", 0), move("t", MIN, "a", "def-1")])).toEqual(["slot-unavailable"]);
  });

  it("a legacy lineup is seeded by a materialising formation change and later swaps then apply (R-B5)", () => {
    const events = [
      legacyLineup,
      start("s", 0),
      formation("t1", MIN, "f7-3-2-1", seat(STARTERS)),
      swap("t2", MIN, "a", "b"),
    ];
    const result = run(events, 2 * MIN);
    expect(result.warnings).toEqual([]);
    expect(placed(result.layout)).toMatchObject({ gk: "b", "def-1": "a" });
  });

  it("a legacy lineup has a null layout until the first formation change", () => {
    expect(run([legacyLineup, start("s", 0)], MIN).layout).toBeNull();
  });

  it("a substitution after a swap takes the slot the outgoing player holds now (S22)", () => {
    const result = run([lineup, start("s", 0), swap("t", MIN, "a", "c"), sub("u", 2 * MIN, "a", "h")], 3 * MIN);
    expect(placed(result.layout)).toMatchObject({ "def-2": "h", gk: "c" });
    expect(result.onField).toContain("h");
  });

  it("a goalkeeper swap raises no warning (S8)", () => {
    const result = run([lineup, start("s", 0), swap("t", MIN, "a", "b")], 2 * MIN);
    expect(result.warnings).toEqual([]);
  });

  it("a formation change replaces the layout (strict slots match)", () => {
    const slots = seat(STARTERS, ["gk", "def-1", "def-2", "mid-1", "mid-2", "mid-3", "fwd-1"]);
    const result = run([lineup, start("s", 0), formation("t", MIN, "f7-2-3-1", slots)], 2 * MIN);
    expect(result.warnings).toEqual([]);
    expect(result.layout).toEqual({ formationId: "f7-2-3-1", slots });
  });

  it("a layout is null for a log with no lineup", () => {
    expect(run([start("s", 0)], MIN).layout).toBeNull();
  });
});

describe("fold of a pre-kickoff substitution (R-A5)", () => {
  const preKickoff: MatchEvent[] = [lineup, sub("u", 1, "a", "h"), start("s", 5 * MIN)];

  it("edits the effective starters: no warning, nobody twice on the field, a leaves, h stays (S14)", () => {
    const result = run(preKickoff, 10 * MIN);
    expect(result.warnings).toEqual([]);
    expect(result.starters).toEqual(["h", "b", "c", "d", "e", "f", "g"]);
    expect([...result.onField].sort()).toEqual(["b", "c", "d", "e", "f", "g", "h"]);
    expect(new Set(result.onField).size).toBe(result.onField.length);
  });

  it("gives the substituted-out player 0 minutes and the incoming one the played minutes (S15)", () => {
    const result = run([...preKickoff, { id: "e", at: 15 * MIN, type: "period-ended" }], 20 * MIN);
    const seconds = (id: string) => result.players.find((p) => p.playerId === id)?.seconds;
    expect(seconds("a")).toBe(0);
    expect(seconds("h")).toBe(600);
    expect(seconds("b")).toBe(600);
    expect(result.players.find((p) => p.playerId === "a")?.stints).toEqual([]);
    expect(result.players.find((p) => p.playerId === "h")?.stints).toEqual([{ in: 5 * MIN, out: null }]);
  });

  it("the incoming player takes the outgoing player's slot (R-B2, S30)", () => {
    const result = run(preKickoff, 10 * MIN);
    expect(placed(result.layout)).toMatchObject({ gk: "h", "def-1": "b" });
  });

  it("before kickoff the fold result shows the effective starters and the layout", () => {
    const result = run([lineup, sub("u", 1, "a", "h")], 10 * MIN);
    expect(result.starters).toEqual(["h", "b", "c", "d", "e", "f", "g"]);
    expect(result.onField).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(placed(result.layout)).toMatchObject({ gk: "h" });
  });

  it("chains: a later pre-kickoff sub can take out the earlier incoming player", () => {
    const result = run([lineup, sub("u1", 1, "a", "h"), sub("u2", 2, "h", "i"), start("s", 5 * MIN)], 6 * MIN);
    expect(result.warnings).toEqual([]);
    expect(result.starters[0]).toBe("i");
    expect([...result.onField].sort()).toEqual(["b", "c", "d", "e", "f", "g", "i"]);
  });

  it("an outgoing player who is not a starter warns out-not-on-field and the substitution has no effect", () => {
    const result = run([lineup, sub("u", 1, "i", "h"), start("s", 5 * MIN)], 6 * MIN);
    expect(codes(result)).toEqual(["out-not-on-field"]);
    expect(result.starters).toEqual(STARTERS);
    expect(result.onField).toHaveLength(7);
  });

  it("an incoming player who already starts warns in-already-on-field and nothing changes", () => {
    const result = run([lineup, sub("u", 1, "a", "b"), start("s", 5 * MIN)], 6 * MIN);
    expect(codes(result)).toEqual(["in-already-on-field"]);
    expect(result.starters).toEqual(STARTERS);
  });

  it("an incoming player who is not called up warns in-not-called-up and still takes the place", () => {
    const result = run([lineup, sub("u", 1, "a", "zz"), start("s", 5 * MIN)], 6 * MIN);
    expect(codes(result)).toEqual(["in-not-called-up"]);
    expect(result.starters[0]).toBe("zz");
    expect(result.calledUp).toContain("zz");
    expect(result.onField).toContain("zz");
  });

  it("does not count toward max-substitutions (#1627-1)", () => {
    const limited: MatchFormat = { ...F7, substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 1 } } };
    const result = run([lineup, sub("u", 1, "a", "h"), start("s", 5 * MIN), sub("v", 8 * MIN, "b", "i")], 10 * MIN, limited);
    expect(codes(result)).toEqual([]);
    const second = run([lineup, sub("u", 1, "a", "h"), start("s", 5 * MIN), sub("v", 8 * MIN, "b", "i"), sub("w", 9 * MIN, "c", "a")], 10 * MIN, limited);
    expect(second.warnings).toEqual([{ code: "max-substitutions", eventId: "w", max: 1, count: 2 }]);
  });

  it("a legacy lineup edits the starters too and keeps the layout null", () => {
    const result = run([legacyLineup, sub("u", 1, "a", "h"), start("s", 5 * MIN)], 6 * MIN);
    expect(result.warnings).toEqual([]);
    expect(result.starters[0]).toBe("h");
    expect(result.layout).toBeNull();
  });

  it("the post-kickoff substitution path is unchanged (still counted, still a stint)", () => {
    const result = run([lineup, start("s", 0), sub("u", 5 * MIN, "a", "h")], 10 * MIN);
    expect(result.players.find((p) => p.playerId === "h")?.stints).toEqual([{ in: 5 * MIN, out: null }]);
    expect(result.starters).toEqual(STARTERS);
  });
});
