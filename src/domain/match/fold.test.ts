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
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const MIN = 60_000;

/** Runs the same pipeline the projection uses: store order -> resolve voids -> fold. */
function run(events: readonly MatchEvent[], now: number, format: MatchFormat = F7) {
  return foldMatch(resolveVoids(recorded(events)).events, format, now);
}

const start = (id: string, at: number): MatchEvent => ({ id, at, type: "period-started" });
const pause = (id: string, at: number): MatchEvent => ({ id, at, type: "clock-paused" });
const resume = (id: string, at: number): MatchEvent => ({ id, at, type: "clock-resumed" });
const end = (id: string, at: number): MatchEvent => ({ id, at, type: "period-ended" });
const voidOf = (id: string, targetId: string, at: number): MatchEvent => ({ id, at, type: "void", targetId });

describe("foldMatch clock", () => {
  it("excludes the paused gap from a closed period", () => {
    const result = run([start("s1", 0), pause("p", 600_000), resume("r", 900_000), end("e", 1_500_000)], 99_999_999);
    expect(result.clock).toEqual({ period: 1, state: "ended", elapsedSeconds: 1200 });
    expect(result.periods).toEqual([{ number: 1, elapsedSeconds: 1200, ended: true }]);
    expect(result.totalElapsedSeconds).toBe(1200);
  });

  it("closes the open running segment with now", () => {
    const result = run([start("s1", 0)], 90_000);
    expect(result.clock).toEqual({ period: 1, state: "running", elapsedSeconds: 90 });
    expect(result.periods).toEqual([{ number: 1, elapsedSeconds: 90, ended: false }]);
  });

  it("does not read now for a closed log", () => {
    const events = [start("s1", 0), end("e", 60_000)];
    expect(run(events, 60_000).clock.elapsedSeconds).toBe(60);
    expect(run(events, 10 ** 12).clock.elapsedSeconds).toBe(60);
    expect(run(events, 0)).toEqual(run(events, 10 ** 12));
  });

  it("does not count now while paused", () => {
    const result = run([start("s1", 0), pause("p", 30_000)], 10 ** 9);
    expect(result.clock).toEqual({ period: 1, state: "paused", elapsedSeconds: 30 });
  });

  it("restarts the elapsed time at 0 in the next period", () => {
    const result = run([start("s1", 0), end("e", 1_200_000), start("s2", 5_000_000)], 5_030_000);
    expect(result.clock).toEqual({ period: 2, state: "running", elapsedSeconds: 30 });
    expect(result.periods).toEqual([
      { number: 1, elapsedSeconds: 1200, ended: true },
      { number: 2, elapsedSeconds: 30, ended: false },
    ]);
    expect(result.totalElapsedSeconds).toBe(1230);
  });

  it("floors seconds once at the output", () => {
    const result = run([start("s1", 0), pause("p", 1_999), resume("r", 5_000), end("e", 6_999)], 0);
    // 1999 ms + 1999 ms = 3998 ms -> 3 s (flooring each segment would give 2 s)
    expect(result.clock.elapsedSeconds).toBe(3);
  });

  it("clamps a now earlier than the last tick to no extra time", () => {
    const result = run([start("s1", 10_000)], 4_000);
    expect(result.clock).toEqual({ period: 1, state: "running", elapsedSeconds: 0 });
  });

  it("reports a not-started clock for an empty log", () => {
    const result = run([], 123);
    expect(result.clock).toEqual({ period: 0, state: "not-started", elapsedSeconds: 0 });
    expect(result.periods).toEqual([]);
    expect(result.totalElapsedSeconds).toBe(0);
  });
});

describe("foldMatch undo of a period end", () => {
  it("pauses the clock at the end instant and excludes the gap", () => {
    const events = [start("s1", 0), end("e", 100_000), voidOf("v", "e", 200_000)];
    const result = run(events, 500_000);
    expect(result.clock).toEqual({ period: 1, state: "paused", elapsedSeconds: 100 });
  });

  it("counts time again only after an explicit resume", () => {
    const events = [
      start("s1", 0),
      end("e", 100_000),
      voidOf("v", "e", 200_000),
      resume("r", 300_000),
      end("e2", 400_000),
    ];
    const result = run(events, 900_000);
    expect(result.clock).toEqual({ period: 1, state: "ended", elapsedSeconds: 200 });
  });

  it("keeps a reactivated period end (void of the void)", () => {
    const events = [start("s1", 0), end("e", 100_000), voidOf("v1", "e", 200_000), voidOf("v2", "v1", 300_000)];
    expect(run(events, 900_000).clock).toEqual({ period: 1, state: "ended", elapsedSeconds: 100 });
  });

  it("reopens a period that was paused when it ended", () => {
    const events = [start("s1", 0), pause("p", 50_000), end("e", 80_000), voidOf("v", "e", 90_000)];
    expect(run(events, 900_000).clock).toEqual({ period: 1, state: "paused", elapsedSeconds: 50 });
  });
});

describe("foldMatch impossible transitions", () => {
  it("ignores a pause while paused and warns", () => {
    const result = run([start("s1", 0), pause("p1", 10_000), pause("p2", 20_000)], 40_000);
    expect(result.clock).toEqual({ period: 1, state: "paused", elapsedSeconds: 10 });
    expect(result.warnings).toEqual([{ code: "period-state", eventId: "p2" }]);
  });

  it("ignores a resume while running and warns", () => {
    const result = run([start("s1", 0), resume("r", 10_000)], 30_000);
    expect(result.clock).toEqual({ period: 1, state: "running", elapsedSeconds: 30 });
    expect(result.warnings).toEqual([{ code: "period-state", eventId: "r" }]);
  });

  it("ignores pause, resume and end when no period exists", () => {
    const result = run([pause("p", 0), resume("r", 1), end("e", 2)], 100);
    expect(result.clock).toEqual({ period: 0, state: "not-started", elapsedSeconds: 0 });
    expect(result.warnings).toEqual([
      { code: "period-state", eventId: "p" },
      { code: "period-state", eventId: "r" },
      { code: "period-state", eventId: "e" },
    ]);
  });

  it("ignores a second end of an already ended period", () => {
    const result = run([start("s1", 0), end("e1", 60_000), end("e2", 90_000)], 0);
    expect(result.clock).toEqual({ period: 1, state: "ended", elapsedSeconds: 60 });
    expect(result.warnings).toEqual([{ code: "period-state", eventId: "e2" }]);
  });

  it("ignores a pause after the period ended", () => {
    const result = run([start("s1", 0), end("e", 60_000), pause("p", 70_000)], 0);
    expect(result.warnings).toEqual([{ code: "period-state", eventId: "p" }]);
  });

  it("implicitly ends an open period when another starts", () => {
    const result = run([start("s1", 0), start("s2", 60_000)], 90_000);
    expect(result.periods).toEqual([
      { number: 1, elapsedSeconds: 60, ended: true },
      { number: 2, elapsedSeconds: 30, ended: false },
    ]);
    expect(result.warnings).toEqual([{ code: "period-state", eventId: "s2" }]);
  });

  it("implicitly ends a paused period when another starts", () => {
    const result = run([start("s1", 0), pause("p", 20_000), start("s2", 90_000)], 90_000);
    expect(result.periods[0]).toEqual({ number: 1, elapsedSeconds: 20, ended: true });
    expect(result.warnings).toEqual([{ code: "period-state", eventId: "s2" }]);
  });
});

describe("foldMatch period limits never block", () => {
  it("warns when a period lasts longer than the format allows", () => {
    const result = run([start("s1", 0), end("e", 26 * MIN)], 0);
    expect(result.clock.elapsedSeconds).toBe(26 * 60);
    expect(result.warnings).toEqual([{ code: "period-over-duration", eventId: "s1", period: 1, limitSeconds: 1500 }]);
  });

  it("does not warn at exactly the limit", () => {
    const result = run([start("s1", 0), end("e", 25 * MIN)], 0);
    expect(result.warnings).toEqual([]);
  });

  it("warns for an open period that runs over at now", () => {
    const result = run([start("s1", 0)], 26 * MIN);
    expect(result.warnings).toEqual([{ code: "period-over-duration", eventId: "s1", period: 1, limitSeconds: 1500 }]);
  });

  it("warns when more periods start than configured", () => {
    const result = run(
      [start("s1", 0), end("e1", MIN), start("s2", 2 * MIN), end("e2", 3 * MIN), start("s3", 4 * MIN)],
      5 * MIN,
    );
    expect(result.clock.period).toBe(3);
    expect(result.warnings).toEqual([{ code: "period-count", eventId: "s3", period: 3, max: 2 }]);
  });

  it("numbers periods by prior starts plus one", () => {
    const result = run([start("s1", 0), end("e1", MIN), start("s2", 2 * MIN)], 3 * MIN);
    expect(result.periods.map((period) => period.number)).toEqual([1, 2]);
  });
});

const STARTERS = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"];
const BENCH = ["b1", "b2", "b3"];

const lineup = (id: string, starters: readonly string[] = STARTERS, bench: readonly string[] = BENCH): MatchEvent => ({
  id,
  at: 0,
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
const benchAdd = (id: string, at: number, playerId: string): MatchEvent => ({
  id,
  at,
  type: "bench-player-added",
  playerId,
});
const benchRemove = (id: string, at: number, playerId: string): MatchEvent => ({
  id,
  at,
  type: "bench-player-removed",
  playerId,
});

const secondsOf = (result: ReturnType<typeof run>) =>
  Object.fromEntries(result.players.map((player) => [player.playerId, player.seconds]));

describe("foldMatch player minutes", () => {
  it("puts starters on the field from the first start and credits running time", () => {
    const result = run([lineup("l"), start("s1", 0)], 60_000);
    expect(result.onField).toEqual(STARTERS);
    expect(secondsOf(result)).toEqual({ p1: 60, p2: 60, p3: 60, p4: 60, p5: 60, p6: 60, p7: 60, b1: 0, b2: 0, b3: 0 });
    expect(result.players.find((player) => player.playerId === "p1")?.stints).toEqual([{ in: 0, out: null }]);
    expect(result.players.find((player) => player.playerId === "b1")?.stints).toEqual([]);
  });

  it("lists players in called-up order: starters, then bench", () => {
    const result = run([lineup("l"), start("s1", 0)], 1_000);
    expect(result.calledUp).toEqual([...STARTERS, ...BENCH]);
    expect(result.players.map((player) => player.playerId)).toEqual([...STARTERS, ...BENCH]);
  });

  it("credits nobody before the first start", () => {
    const result = run([lineup("l")], 600_000);
    expect(result.onField).toEqual([]);
    expect(secondsOf(result).p1).toBe(0);
    expect(result.calledUp).toEqual([...STARTERS, ...BENCH]);
  });

  it("splits the time of a substitution made on a running clock", () => {
    const result = run([lineup("l"), start("s1", 0), sub("x", 600_000, "p1", "b1"), end("e", 1_200_000)], 9_999_999);
    expect(secondsOf(result)).toMatchObject({ p1: 600, b1: 600, p2: 1200, b2: 0 });
    expect(result.onField).toEqual(["p2", "p3", "p4", "p5", "p6", "p7", "b1"]);
    const stints = (id: string) => result.players.find((player) => player.playerId === id)?.stints;
    expect(stints("p1")).toEqual([{ in: 0, out: 600_000 }]);
    expect(stints("b1")).toEqual([{ in: 600_000, out: null }]);
  });

  it("credits nothing for a substitution made while paused", () => {
    const events = [
      lineup("l"),
      start("s1", 0),
      pause("p", 300_000),
      sub("x", 400_000, "p1", "b1"),
      resume("r", 500_000),
      end("e", 800_000),
    ];
    const result = run(events, 0);
    expect(secondsOf(result)).toMatchObject({ p1: 300, b1: 300, p2: 600 });
  });

  it("credits nothing for a substitution made between periods", () => {
    const events = [
      lineup("l"),
      start("s1", 0),
      end("e1", 600_000),
      sub("x", 700_000, "p1", "b1"),
      start("s2", 1_000_000),
      end("e2", 1_600_000),
    ];
    const result = run(events, 0);
    expect(secondsOf(result)).toMatchObject({ p1: 600, b1: 600, p2: 1200 });
  });

  it("keeps the on-field set into the next period", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 600_000, "p1", "b1"), end("e1", 1_200_000), start("s2", 2_000_000)];
    const result = run(events, 2_300_000);
    expect(result.onField).toContain("b1");
    expect(result.onField).not.toContain("p1");
    expect(secondsOf(result)).toMatchObject({ p1: 600, b1: 900, p2: 1500 });
  });

  it("excludes a voided substitution", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 600_000, "p1", "b1"), voidOf("v", "x", 700_000), end("e", 1_200_000)];
    const result = run(events, 0);
    expect(secondsOf(result)).toMatchObject({ p1: 1200, b1: 0 });
    expect(result.onField).toContain("p1");
  });

  it("gives the same minutes for any now once the log is closed", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 600_000, "p1", "b1"), end("e", 1_200_000)];
    expect(run(events, 1_200_000).players).toEqual(run(events, 10 ** 12).players);
  });

  it("appends a late bench player with 0 s after the bench", () => {
    const result = run([lineup("l"), start("s1", 0), benchAdd("a", 100_000, "late")], 200_000);
    expect(result.calledUp).toEqual([...STARTERS, ...BENCH, "late"]);
    expect(secondsOf(result).late).toBe(0);
  });

  it("excludes a removed bench player from the called-up list", () => {
    const result = run([lineup("l"), start("s1", 0), benchRemove("r", 100_000, "b2")], 200_000);
    expect(result.calledUp).toEqual([...STARTERS, "b1", "b3"]);
    expect(result.players.map((player) => player.playerId)).not.toContain("b2");
  });

  it("keeps the minutes of a removed player who already played", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 600_000, "p1", "b1"), benchRemove("r", 700_000, "p1")];
    const result = run(events, 900_000);
    expect(result.calledUp).not.toContain("p1");
    expect(secondsOf(result).p1).toBe(600);
  });

  it("uses the last lineup before the first start without warnings", () => {
    const second = lineup("l2", ["q1", "q2", "q3", "q4", "q5", "q6", "q7"], ["r1"]);
    const result = run([lineup("l1"), second, start("s1", 0)], 10_000);
    expect(result.calledUp).toEqual(["q1", "q2", "q3", "q4", "q5", "q6", "q7", "r1"]);
    expect(result.onField).toEqual(["q1", "q2", "q3", "q4", "q5", "q6", "q7"]);
    expect(result.warnings).toEqual([]);
  });
});

const noReentry: MatchFormat = { ...F7, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" } } };
const limited = (max: number): MatchFormat => ({
  ...F7,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max } },
});
const warningsOf = (result: ReturnType<typeof run>) => result.warnings;

describe("foldMatch substitution warnings", () => {
  it("warns on a re-entry when the format forbids it, without blocking", () => {
    const events = [
      lineup("l"),
      start("s1", 0),
      sub("x1", 100_000, "p1", "b1"),
      sub("x2", 200_000, "b1", "b2"),
      sub("x3", 300_000, "b2", "b1"),
    ];
    const result = run(events, 400_000, noReentry);
    expect(warningsOf(result)).toEqual([{ code: "reentry", eventId: "x3" }]);
    expect(result.onField).toContain("b1");
    expect(secondsOf(result).b1).toBe(100 + 100);
  });

  it("warns when a starter who was substituted off comes back", () => {
    const events = [lineup("l"), start("s1", 0), sub("x1", 100_000, "p1", "b1"), sub("x2", 200_000, "b1", "p1")];
    expect(warningsOf(run(events, 300_000, noReentry))).toEqual([{ code: "reentry", eventId: "x2" }]);
  });

  it("does not warn on a re-entry when the format allows it", () => {
    const events = [lineup("l"), start("s1", 0), sub("x1", 100_000, "p1", "b1"), sub("x2", 200_000, "b1", "p1")];
    expect(warningsOf(run(events, 300_000, F7))).toEqual([]);
  });

  it("warns on every substitution beyond the limit with the running count", () => {
    const subs = ["b1", "b2", "b3"].flatMap((inn, index) => [
      sub(`x${index}a`, 10_000 * (index + 1), STARTERS[index] ?? "p1", inn),
    ]);
    const result = run([lineup("l"), start("s1", 0), ...subs], 100_000, limited(2));
    expect(warningsOf(result)).toEqual([{ code: "max-substitutions", eventId: "x2a", max: 2, count: 3 }]);
    expect(result.onField).toContain("b3");
  });

  it("never warns about the number of substitutions when unlimited or unset", () => {
    const subs = ["b1", "b2", "b3"].map((inn, index) => sub(`x${index}`, 10_000 * (index + 1), STARTERS[index] ?? "p1", inn));
    const unset: MatchFormat = { ...F7, substitutions: { reentry: true, maxSubstitutions: { kind: "unset" } } };
    expect(warningsOf(run([lineup("l"), start("s1", 0), ...subs], 100_000, F7))).toEqual([]);
    expect(warningsOf(run([lineup("l"), start("s1", 0), ...subs], 100_000, unset))).toEqual([]);
  });

  it("does not count voided substitutions toward the limit", () => {
    const events = [
      lineup("l"),
      start("s1", 0),
      sub("x1", 10_000, "p1", "b1"),
      sub("x2", 20_000, "p2", "b2"),
      sub("x3", 30_000, "p3", "b3"),
      voidOf("v", "x3", 40_000),
    ];
    expect(warningsOf(run(events, 100_000, limited(2)))).toEqual([]);
  });

  it("warns when the player going out is not on the field and still brings the other one in", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 10_000, "b3", "b1")];
    const result = run(events, 20_000);
    expect(warningsOf(result)).toEqual([
      { code: "out-not-on-field", eventId: "x" },
      { code: "too-many-on-field", eventId: "x", expected: 7, actual: 8 },
    ]);
    expect(result.onField).toEqual([...STARTERS, "b1"]);
    expect(secondsOf(result).b1).toBe(10);
  });

  it("warns when the player coming in is already on the field, without duplicating", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 10_000, "p1", "p2")];
    const result = run(events, 20_000);
    expect(warningsOf(result)).toEqual([{ code: "in-already-on-field", eventId: "x" }]);
    expect(result.onField).toEqual(["p2", "p3", "p4", "p5", "p6", "p7"]);
    expect(secondsOf(result).p2).toBe(20);
  });

  it("appends a player who was not called up and warns", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 10_000, "p1", "stranger")];
    const result = run(events, 20_000);
    expect(warningsOf(result)).toEqual([{ code: "in-not-called-up", eventId: "x" }]);
    expect(result.calledUp).toEqual([...STARTERS, ...BENCH, "stranger"]);
    expect(secondsOf(result).stranger).toBe(10);
  });

  it("treats a removed player as not called up when he is substituted in", () => {
    const events = [lineup("l"), start("s1", 0), benchRemove("r", 5_000, "b1"), sub("x", 10_000, "p1", "b1")];
    const result = run(events, 20_000);
    expect(warningsOf(result)).toEqual([{ code: "in-not-called-up", eventId: "x" }]);
    expect(result.calledUp).toContain("b1");
  });

  it("flags a bench change that names an on-field player and leaves the field alone", () => {
    const events = [lineup("l"), start("s1", 0), benchRemove("r", 5_000, "p1"), benchAdd("a", 6_000, "p2")];
    const result = run(events, 20_000);
    expect(warningsOf(result)).toEqual([
      { code: "bench-player-on-field", eventId: "r" },
      { code: "bench-player-on-field", eventId: "a" },
    ]);
    expect(result.onField).toEqual(STARTERS);
    expect(result.calledUp).toContain("p1");
    expect(secondsOf(result).p1).toBe(20);
  });

  it("warns when the starters do not match the players on the field of the format", () => {
    const six = lineup("l", STARTERS.slice(0, 6), BENCH);
    const result = run([six, start("s1", 0)], 10_000);
    expect(warningsOf(result)).toEqual([{ code: "starters-count", eventId: "l", expected: 7, actual: 6 }]);
    expect(result.onField).toHaveLength(6);
  });

  it("warns about the starters count of the lineup that wins, not of a replaced one", () => {
    const events = [lineup("l1", STARTERS.slice(0, 6)), lineup("l2"), start("s1", 0)];
    expect(warningsOf(run(events, 10_000))).toEqual([]);
  });

  it("warns about the starters count even before the match starts", () => {
    const result = run([lineup("l", [...STARTERS, "extra"])], 10_000);
    expect(warningsOf(result)).toEqual([{ code: "starters-count", eventId: "l", expected: 7, actual: 8 }]);
  });

  it("ignores a lineup stored after the first start and warns", () => {
    const other = lineup("late", ["q1", "q2"], ["q3"]);
    const result = run([lineup("l"), start("s1", 0), other], 10_000);
    expect(warningsOf(result)).toEqual([{ code: "lineup-after-start", eventId: "late" }]);
    expect(result.calledUp).toEqual([...STARTERS, ...BENCH]);
    expect(result.onField).toEqual(STARTERS);
  });

  it("emits warnings in canonical order", () => {
    const events = [
      lineup("l", STARTERS.slice(0, 6)),
      start("s1", 0),
      pause("p1", 10_000),
      pause("p2", 20_000),
      sub("x", 30_000, "b3", "b1"),
    ];
    expect(warningsOf(run(events, 40_000)).map((warning) => warning.code)).toEqual([
      "starters-count",
      "period-state",
      "out-not-on-field",
    ]);
  });
});

const goalAt = (id: string, at: number, scorer = "p1", extra: object = {}): MatchEvent =>
  ({ id, at, type: "goal-scored", scorer, ...extra }) as MatchEvent;
const conceded = (id: string, at: number, extra: object = {}): MatchEvent =>
  ({ id, at, type: "opponent-goal-scored", ...extra }) as MatchEvent;
/** A stored goal-scored with arbitrary (possibly invalid) fields, bypassing append. */
const rawGoal = (id: string, at: number, extra: object): MatchEvent => ({ id, at, type: "goal-scored", ...extra }) as MatchEvent;

const goalsOf = (result: ReturnType<typeof run>) =>
  result.goals.map(({ eventId, side, period, minute, minuteSource }) => ({ eventId, side, period, minute, minuteSource }));

describe("foldMatch goal minute derivation", () => {
  it("derives period and minute from the elapsed time of the period", () => {
    const result = run([lineup("l"), start("s1", 0), goalAt("g1", 30_000), goalAt("g2", 60_000), goalAt("g3", 59_000)], 0);
    expect(goalsOf(result)).toEqual([
      { eventId: "g1", side: "own", period: 1, minute: 1, minuteSource: "derived" },
      { eventId: "g3", side: "own", period: 1, minute: 1, minuteSource: "derived" },
      { eventId: "g2", side: "own", period: 1, minute: 2, minuteSource: "derived" },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("restarts the minute in the second period", () => {
    const events = [lineup("l"), start("s1", 0), end("e1", 1_500_000), start("s2", 2_000_000), goalAt("g", 2_090_000)];
    expect(goalsOf(run(events, 9_000_000))).toEqual([
      { eventId: "g", side: "own", period: 2, minute: 2, minuteSource: "derived" },
    ]);
  });

  it("excludes the paused gap from the minute", () => {
    const events = [lineup("l"), start("s1", 0), pause("p", 600_000), resume("r", 900_000), goalAt("g", 960_000)];
    expect(goalsOf(run(events, 2_000_000))[0]?.minute).toBe(12);
  });

  it("does not cap the minute: a clock stopped at 25:00 gives 26 and stoppage grows", () => {
    const events = [lineup("l"), start("s1", 0), goalAt("g1", 1_500_000), goalAt("g2", 1_570_000), end("e", 1_600_000)];
    const result = run(events, 9_000_000);
    expect(goalsOf(result).map((goal) => goal.minute)).toEqual([26, 27]);
    // Only the period-length warning: the goals themselves raise nothing.
    expect(result.warnings).toEqual([{ code: "period-over-duration", eventId: "s1", period: 1, limitSeconds: 1500 }]);
  });

  it("does not move the clock for a goal: minutes of players are unchanged", () => {
    const result = run([lineup("l"), start("s1", 0), goalAt("g", 30_000), end("e", 120_000)], 0);
    expect(secondsOf(result).p1).toBe(120);
    expect(result.clock).toEqual({ period: 1, state: "ended", elapsedSeconds: 120 });
  });
});

describe("foldMatch goal clock and scorer warnings", () => {
  it("warns clock-not-running for a goal while paused, with the frozen minute", () => {
    const result = run([lineup("l"), start("s1", 0), pause("p", 150_000), goalAt("g", 400_000)], 9_000_000);
    expect(result.warnings).toEqual([{ code: "clock-not-running", eventId: "g" }]);
    expect(goalsOf(result)).toEqual([{ eventId: "g", side: "own", period: 1, minute: 3, minuteSource: "derived" }]);
  });

  it("warns between periods and after the match end with the last minute of the closed period", () => {
    const events = [
      lineup("l"),
      start("s1", 0),
      end("e1", 600_000),
      conceded("between", 700_000),
      start("s2", 800_000),
      end("e2", 1_100_000),
      goalAt("after", 1_200_000),
    ];
    const result = run(events, 9_000_000);
    expect(result.warnings).toEqual([
      { code: "clock-not-running", eventId: "between" },
      { code: "clock-not-running", eventId: "after" },
    ]);
    expect(goalsOf(result)).toEqual([
      { eventId: "between", side: "opponent", period: 1, minute: 11, minuteSource: "derived" },
      { eventId: "after", side: "own", period: 2, minute: 6, minuteSource: "derived" },
    ]);
  });

  it("does not warn while the clock runs", () => {
    expect(run([lineup("l"), start("s1", 0), goalAt("g", 5_000)], 9_000).warnings).toEqual([]);
  });

  it("warns scorer-not-on-field for a bench player and still counts the goal", () => {
    const result = run([lineup("l"), start("s1", 0), goalAt("g", 5_000, "b1")], 9_000);
    expect(result.warnings).toEqual([{ code: "scorer-not-on-field", eventId: "g" }]);
    expect(result.score).toEqual({ own: 1, opponent: 0 });
    expect(result.goals[0]?.scorer).toBe("b1");
  });

  it("does not warn for a scorer on the field or subbed on just before", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 10_000, "p1", "b1"), goalAt("g1", 20_000, "b1"), goalAt("g2", 21_000, "p2")];
    expect(run(events, 90_000).warnings).toEqual([]);
  });

  it("warns for a player already subbed off", () => {
    const events = [lineup("l"), start("s1", 0), sub("x", 10_000, "p1", "b1"), goalAt("g", 20_000, "p1")];
    expect(run(events, 90_000).warnings).toEqual([{ code: "scorer-not-on-field", eventId: "g" }]);
  });

  it("never warns scorer-not-on-field for an opponent own goal or a goal against us", () => {
    const events = [lineup("l"), start("s1", 0), rawGoal("own", 5_000, { opponentOwnGoal: true }), conceded("c", 6_000)];
    expect(run(events, 90_000).warnings).toEqual([]);
  });
});

describe("foldMatch manual goal minute", () => {
  it("wins over the derived minute with no warning on mismatch", () => {
    const events = [lineup("l"), start("s1", 0), goalAt("g", 150_000, "p1", { minute: { period: 1, minute: 7 } })];
    const result = run(events, 300_000);
    expect(goalsOf(result)).toEqual([{ eventId: "g", side: "own", period: 1, minute: 7, minuteSource: "manual" }]);
    expect(result.warnings).toEqual([]);
  });

  it("warns manual-minute-period when the manual period was never played (inert, D-34 amended by decision 12)", () => {
    const events = [lineup("l"), start("s1", 0), goalAt("g", 150_000, "p1", { minute: { period: 2, minute: 1 } })];
    const result = run(events, 300_000);
    expect(result.warnings).toEqual([{ code: "manual-minute-period", eventId: "g", period: 2, currentPeriod: 1, max: 2 }]);
    expect(goalsOf(result)).toEqual([{ eventId: "g", side: "own", period: 2, minute: 1, minuteSource: "manual" }]);
    expect(result.score.own).toBe(1);
  });

  it("warns manual-minute-period when the period is beyond the format even if it is running (inert)", () => {
    const events = [lineup("l"), start("s1", 0), end("e", 1_000), start("s2", 2_000), end("e2", 3_000), start("s3", 4_000), conceded("g", 5_000, { minute: { period: 3, minute: 4 } })];
    const warnings = run(events, 300_000).warnings.filter((warning) => warning.eventId === "g");
    expect(warnings).toEqual([{ code: "manual-minute-period", eventId: "g", period: 3, currentPeriod: 3, max: 2 }]);
  });

  it("does not warn for a played manual period; the minute is clamped silently to its played end", () => {
    const events = [lineup("l"), start("s1", 0), end("e", 1_000), start("s2", 2_000), conceded("g", 5_000, { minute: { period: 1, minute: 20 } })];
    const result = run(events, 300_000);
    expect(result.warnings).toEqual([]);
    expect(goalsOf(result)).toEqual([{ eventId: "g", side: "opponent", period: 1, minute: 20, minuteSource: "manual" }]);
  });
});

describe("foldMatch stored invalid goals", () => {
  it("counts a goal with a malformed manual minute using the derived minute", () => {
    const bad = [{ period: 1, minute: 0 }, { period: 1.5, minute: 2 }, "3", null, { period: 1 }];
    for (const minute of bad) {
      const result = run([lineup("l"), start("s1", 0), rawGoal("g", 150_000, { scorer: "p1", minute })], 300_000);
      expect(result.score).toEqual({ own: 1, opponent: 0 });
      expect(goalsOf(result)).toEqual([{ eventId: "g", side: "own", period: 1, minute: 3, minuteSource: "derived" }]);
      expect(result.warnings).toEqual([{ code: "manual-minute-ignored", eventId: "g" }]);
    }
  });

  it("applies the same rule to a goal against us", () => {
    const result = run([lineup("l"), start("s1", 0), conceded("c", 150_000, { minute: { period: 0, minute: 1 } })], 300_000);
    expect(result.score).toEqual({ own: 0, opponent: 1 });
    expect(result.warnings).toEqual([{ code: "manual-minute-ignored", eventId: "c" }]);
  });

  it("ignores a goal with broken attribution with a single goal-ignored warning", () => {
    const broken = [
      { scorer: "p1", opponentOwnGoal: true },
      {},
      { opponentOwnGoal: false },
      { scorer: "   " },
      { scorer: 7 },
      { scorer: "p1", opponentOwnGoal: "yes" },
    ];
    for (const extra of broken) {
      const result = run([lineup("l"), start("s1", 0), rawGoal("bad", 10_000, extra), goalAt("ok", 20_000)], 300_000);
      expect(result.score).toEqual({ own: 1, opponent: 0 });
      expect(goalsOf(result)).toEqual([{ eventId: "ok", side: "own", period: 1, minute: 1, minuteSource: "derived" }]);
      expect(result.warnings).toEqual([{ code: "goal-ignored", eventId: "bad" }]);
    }
  });

  it("keeps the clock and later minutes unaffected by an ignored goal", () => {
    const withBad = run([lineup("l"), start("s1", 0), rawGoal("bad", 30_000, {}), goalAt("g", 90_000)], 120_000);
    const without = run([lineup("l"), start("s1", 0), goalAt("g", 90_000)], 120_000);
    expect(withBad.clock).toEqual(without.clock);
    expect(withBad.players).toEqual(without.players);
    expect(withBad.goals).toEqual(without.goals);
  });

  it("emits only goal-ignored (no minute or clock warnings) for a broken goal with a bad minute while paused", () => {
    const events = [lineup("l"), start("s1", 0), pause("p", 10_000), rawGoal("bad", 20_000, { minute: { period: 0, minute: 0 } })];
    expect(run(events, 300_000).warnings).toEqual([{ code: "goal-ignored", eventId: "bad" }]);
  });

  it("ignores a goal before the first period start with only goal-before-start", () => {
    const events = [lineup("l"), rawGoal("early", 0, {}), start("s1", 10_000), goalAt("g", 20_000)];
    const result = run(events, 300_000);
    expect(result.warnings).toEqual([{ code: "goal-before-start", eventId: "early" }]);
    expect(result.score).toEqual({ own: 1, opponent: 0 });
    expect(result.goals).toHaveLength(1);
  });

  it("ignores a goal in a log that never starts", () => {
    const result = run([conceded("c", 5_000)], 9_000);
    expect(result.warnings).toEqual([{ code: "goal-before-start", eventId: "c" }]);
    expect(result.score).toEqual({ own: 0, opponent: 0 });
  });

  it("ignores stray scorer and flag fields on a goal against us", () => {
    const result = run([lineup("l"), start("s1", 0), conceded("c", 5_000, { scorer: "p1", opponentOwnGoal: true })], 9_000);
    expect(result.warnings).toEqual([]);
    expect(result.goals).toEqual([
      { eventId: "c", side: "opponent", scorer: null, opponentOwnGoal: false, period: 1, minute: 1, minuteSource: "derived" },
    ]);
  });
});

describe("foldMatch score and goals", () => {
  it("lists an own goal, a guest goal and a goal against us with the exact entry shape", () => {
    const events = [
      lineup("l"),
      start("s1", 0),
      goalAt("a", 10_000, "p1"),
      rawGoal("b", 20_000, { opponentOwnGoal: true }),
      conceded("c", 30_000),
      goalAt("d", 40_000, "guest-1"),
    ];
    const result = run(events, 9_000);
    expect(result.score).toEqual({ own: 3, opponent: 1 });
    expect(result.goals).toEqual([
      { eventId: "a", side: "own", scorer: "p1", opponentOwnGoal: false, period: 1, minute: 1, minuteSource: "derived" },
      { eventId: "b", side: "own", scorer: null, opponentOwnGoal: true, period: 1, minute: 1, minuteSource: "derived" },
      { eventId: "c", side: "opponent", scorer: null, opponentOwnGoal: false, period: 1, minute: 1, minuteSource: "derived" },
      { eventId: "d", side: "own", scorer: "guest-1", opponentOwnGoal: false, period: 1, minute: 1, minuteSource: "derived" },
    ]);
    expect(result.warnings).toEqual([{ code: "scorer-not-on-field", eventId: "d" }]);
  });

  it("treats opponentOwnGoal false as a normal scorer goal", () => {
    const result = run([lineup("l"), start("s1", 0), goalAt("g", 5_000, "p2", { opponentOwnGoal: false })], 9_000);
    expect(result.goals[0]).toMatchObject({ scorer: "p2", opponentOwnGoal: false });
  });

  it("is zero-zero with no goals once the match has started", () => {
    const result = run([lineup("l"), start("s1", 0)], 9_000);
    expect(result.score).toEqual({ own: 0, opponent: 0 });
    expect(result.goals).toEqual([]);
  });

  it("orders goals by instant, ties by sequence, whatever the append order", () => {
    const result = run([lineup("l"), start("s1", 0), goalAt("late", 50_000), goalAt("tie1", 20_000), conceded("tie2", 20_000), goalAt("early", 10_000)], 9_000_000);
    expect(result.goals.map((goal) => goal.eventId)).toEqual(["early", "tie1", "tie2", "late"]);
  });
});

const lateSub = (
  id: string,
  at: number,
  outPlayerId: string,
  inPlayerId: string,
  period: number,
  minute: number,
): MatchEvent => ({ id, at, type: "late-substitution", outPlayerId, inPlayerId, minute: { period, minute } });

const periodSecondsOf = (result: ReturnType<typeof run>, playerId: string) =>
  result.players.find((player) => player.playerId === playerId)?.periodSeconds;

describe("foldMatch periodSeconds", () => {
  it("S1.2a splits a starter's running time per period and reconciles with seconds", () => {
    const result = run([lineup("l"), start("s1", 0), end("e1", 630_000), start("s2", 2_000_000), end("e2", 2_630_000)], 9_000_000);
    expect(periodSecondsOf(result, "p1")).toEqual([630, 630]);
    expect(secondsOf(result).p1).toBe(1260);
  });

  it("S1.3a excludes paused time", () => {
    const result = run(
      [lineup("l"), start("s1", 0), pause("p", 300_000), resume("r", 480_000), end("e1", 810_000)],
      9_000_000,
    );
    expect(periodSecondsOf(result, "p1")).toEqual([630]);
  });

  it("S1.4a splits a mid-period substitution between outgoing and incoming player", () => {
    const result = run(
      [lineup("l"), start("s1", 0), end("e1", 1_000_000), start("s2", 2_000_000), sub("S", 2_300_000, "p1", "b1"), end("e2", 2_630_000)],
      9_000_000,
    );
    expect(periodSecondsOf(result, "p1")).toEqual([1000, 300]);
    expect(periodSecondsOf(result, "b1")).toEqual([0, 330]);
  });

  it("S1.4b places a late substitution at its manual-minute instant", () => {
    const result = run([lineup("l"), start("s1", 0), end("e1", 600_000), lateSub("L", 900_000, "p1", "b1", 1, 8)], 9_000_000);
    expect(periodSecondsOf(result, "p1")).toEqual([420]);
    expect(periodSecondsOf(result, "b1")).toEqual([180]);
  });

  it("S1.4c keeps the invariant for a clamped late substitution", () => {
    const result = run([lineup("l"), start("s1", 0), end("e1", 600_000), lateSub("L", 900_000, "p1", "b1", 1, 30)], 9_000_000);
    expect(periodSecondsOf(result, "p1")).toEqual([600]);
    expect(periodSecondsOf(result, "b1")).toEqual([0]);
    expect(secondsOf(result).p1).toBe(600);
  });

  it("S1.4d an inert late substitution changes nobody's periodSeconds", () => {
    const base = run([lineup("l"), start("s1", 0), end("e1", 600_000)], 9_000_000);
    const result = run([lineup("l"), start("s1", 0), end("e1", 600_000), lateSub("L", 900_000, "p1", "b1", 2, 5)], 9_000_000);
    expect(result.players.map((player) => player.periodSeconds)).toEqual(base.players.map((player) => player.periodSeconds));
  });

  it("S1.5a ignores a voided substitution", () => {
    const events = [lineup("l"), start("s1", 0), sub("S", 100_000, "p1", "b1"), end("e1", 600_000)];
    const voided = run([...events, voidOf("v", "S", 700_000)], 9_000_000);
    const without = run([lineup("l"), start("s1", 0), end("e1", 600_000)], 9_000_000);
    expect(periodSecondsOf(voided, "p1")).toEqual([600]);
    expect(periodSecondsOf(voided, "b1")).toEqual([0]);
    expect(voided.players.map((player) => player.periodSeconds)).toEqual(without.players.map((player) => player.periodSeconds));
  });

  it("S1.6a includes the open period up to now", () => {
    const result = run([lineup("l"), start("s1", 0)], 250_000);
    expect(periodSecondsOf(result, "p1")).toEqual([250]);
    expect(secondsOf(result).p1).toBe(250);
  });

  it("S1.7 keeps periodSeconds for a removed player who already played", () => {
    const result = run([lineup("l"), start("s1", 0), sub("S", 100_000, "p1", "b1"), benchRemove("r", 150_000, "p1"), end("e1", 600_000)], 9_000_000);
    expect(periodSecondsOf(result, "p1")).toEqual([100]);
  });

  it("S1.2c gives a called-up player who never played zeros for every started period", () => {
    const result = run([lineup("l"), start("s1", 0), end("e1", 600_000), start("s2", 700_000), end("e2", 1_300_000)], 9_000_000);
    expect(periodSecondsOf(result, "b3")).toEqual([0, 0]);
    expect(secondsOf(result).b3).toBe(0);
  });

  it("has no entries before any period started", () => {
    const result = run([lineup("l")], 9_000_000);
    expect(periodSecondsOf(result, "p1")).toEqual([]);
  });

  it("S1.2b apportions sub-second remainders so the periods add up to seconds (ties: earlier period)", () => {
    const result = run([lineup("l"), start("s1", 0), end("e1", 600_600), start("s2", 1_000_000), end("e2", 1_600_600)], 9_000_000);
    expect(secondsOf(result).p1).toBe(1201);
    expect(periodSecondsOf(result, "p1")).toEqual([601, 600]);
  });

  it("covers an extra period beyond the format", () => {
    const result = run(
      [lineup("l"), start("s1", 0), end("e1", 600_000), start("s2", 700_000), end("e2", 1_300_000), start("s3", 1_400_000), end("e3", 1_700_000)],
      9_000_000,
    );
    expect(periodSecondsOf(result, "p1")).toEqual([600, 600, 300]);
  });

  it("counts a reopened period again only after the explicit resume", () => {
    const result = run(
      [lineup("l"), start("s1", 0), end("e1", 600_000), voidOf("v", "e1", 700_000), resume("r", 800_000), end("e2", 1_000_000)],
      9_000_000,
    );
    expect(periodSecondsOf(result, "p1")).toEqual([800]);
  });

  it("reconciles sum(periodSeconds) === seconds with non-negative integers over many shapes", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const a = (seed * 7919) % 1000;
      const b = (seed * 104_729) % 1000;
      const result = run(
        [
          lineup("l"),
          start("s1", 0),
          sub("S", 100_000 + a, "p1", "b1"),
          end("e1", 600_000 + a * 3),
          start("s2", 700_000),
          pause("p", 800_000 + b),
          resume("r", 850_000),
          sub("T", 900_000 + b, "b1", "p1"),
          end("e2", 1_300_000 + a + b),
        ],
        9_000_000,
      );
      for (const player of result.players) {
        expect(player.periodSeconds.every((value) => Number.isInteger(value) && value >= 0)).toBe(true);
        expect(player.periodSeconds.reduce((sum, value) => sum + value, 0)).toBe(player.seconds);
      }
    }
  });
});
