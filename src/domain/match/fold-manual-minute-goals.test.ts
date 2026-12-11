import { describe, expect, it } from "vitest";
import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import { foldMatch } from "@/domain/match/fold";
import { resolveVoids } from "@/domain/match/resolve-voids";
import { recorded } from "@/domain/match/test-helpers";
import type { MatchFormat } from "@/domain/team";

const F25: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const MIN = 60_000;
const STARTERS = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"];
const BENCH = ["b1", "b2", "b3"];

function runRecorded(log: readonly RecordedEvent[], now: number) {
  return foldMatch(resolveVoids(log).events, F25, now);
}
const run = (events: readonly MatchEvent[], now: number) => runRecorded(recorded(events), now);

const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: STARTERS, bench: BENCH };
const start = (id: string, at: number): MatchEvent => ({ id, at, type: "period-started" });
const pause = (id: string, at: number): MatchEvent => ({ id, at, type: "clock-paused" });
const resume = (id: string, at: number): MatchEvent => ({ id, at, type: "clock-resumed" });
const end = (id: string, at: number): MatchEvent => ({ id, at, type: "period-ended" });
const sub = (id: string, at: number, outPlayerId: string, inPlayerId: string): MatchEvent => ({
  id,
  at,
  type: "substitution",
  outPlayerId,
  inPlayerId,
});
const goal = (id: string, at: number, scorer: string, minute?: { period: number; minute: number }): MatchEvent =>
  ({ id, at, type: "goal-scored", scorer, ...(minute ? { minute } : {}) }) as MatchEvent;
const ownGoal = (id: string, at: number, minute?: { period: number; minute: number }): MatchEvent =>
  ({ id, at, type: "goal-scored", opponentOwnGoal: true, ...(minute ? { minute } : {}) }) as MatchEvent;
const conceded = (id: string, at: number, minute?: { period: number; minute: number }): MatchEvent =>
  ({ id, at, type: "opponent-goal-scored", ...(minute ? { minute } : {}) }) as MatchEvent;
const voidOf = (id: string, targetId: string, at: number): MatchEvent => ({ id, at, type: "void", targetId });

const codes = (result: ReturnType<typeof run>) => result.warnings.map((warning) => `${warning.code}:${warning.eventId}`);
const labels = (result: ReturnType<typeof run>) =>
  result.goals.map(({ eventId, period, minute, minuteSource }) => ({ eventId, period, minute, minuteSource }));

describe("foldMatch manual-minute goals (decision 12): clock warning", () => {
  it("MG7.1 emits no clock-not-running for a manual-minute goal recorded after the end", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), goal("g", 40 * MIN, "p1", { period: 1, minute: 7 })], 50 * MIN);
    expect(result.warnings).toEqual([]);
    expect(result.score).toEqual({ own: 1, opponent: 0 });
  });

  it("MG7.1 emits no clock-not-running for a manual-minute goal recorded while paused", () => {
    const result = run([lineup, start("s1", 0), pause("p", 5 * MIN), goal("g", 6 * MIN, "p1", { period: 1, minute: 3 })], 7 * MIN);
    expect(result.warnings).toEqual([]);
  });

  it("MG1.6 keeps clock-not-running for a goal without a manual minute", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), goal("g", 40 * MIN, "p1")], 50 * MIN);
    expect(codes(result)).toEqual(["clock-not-running:g"]);
  });

  it("MG2.2 a live goal keeps the derived minute", () => {
    const result = run([lineup, start("s1", 0), goal("g", 90_000, "p1")], 3 * MIN);
    expect(labels(result)).toEqual([{ eventId: "g", period: 1, minute: 2, minuteSource: "derived" }]);
  });
});

describe("foldMatch manual-minute goals: scorer checked at the placed moment", () => {
  it("MG7.2 accepts a scorer who was on the field at that minute but was benched later", () => {
    const events = [lineup, start("s1", 0), sub("x", 10 * MIN, "p1", "b1"), end("e1", 25 * MIN), goal("g", 40 * MIN, "p1", { period: 1, minute: 7 })];
    expect(run(events, 50 * MIN).warnings).toEqual([]);
  });

  it("MG7.3 warns scorer-not-on-field for a scorer who came on after that minute, and still counts", () => {
    const events = [lineup, start("s1", 0), sub("x", 10 * MIN, "p1", "b1"), end("e1", 25 * MIN), goal("g", 40 * MIN, "b1", { period: 1, minute: 7 })];
    const result = run(events, 50 * MIN);
    expect(codes(result)).toEqual(["scorer-not-on-field:g"]);
    expect(result.score.own).toBe(1);
  });

  it("MG7.4 a pause does not shift the minute: running 10:00 is wall-clock 13:00 after a 3 min pause", () => {
    const base = [lineup, start("s1", 0), pause("p", 5 * MIN), resume("r", 8 * MIN), sub("x", 13 * MIN, "p1", "b1"), end("e1", 28 * MIN)];
    expect(run([...base, goal("g", 40 * MIN, "b1", { period: 1, minute: 11 })], 50 * MIN).warnings).toEqual([]);
    expect(codes(run([...base, goal("g", 40 * MIN, "b1", { period: 1, minute: 10 })], 50 * MIN))).toEqual(["scorer-not-on-field:g"]);
  });

  it("MG7.5 a minute beyond the played end is clamped silently and the label stays", () => {
    const events = [lineup, start("s1", 0), sub("x", 15 * MIN, "p1", "b1"), end("e1", 20 * MIN), goal("g", 40 * MIN, "b1", { period: 1, minute: 30 })];
    const result = run(events, 50 * MIN);
    expect(result.warnings).toEqual([]);
    expect(labels(result)).toEqual([{ eventId: "g", period: 1, minute: 30, minuteSource: "manual" }]);
  });

  it("MG7.5 a clamped goal still warns when the scorer is not on the field at the period end", () => {
    const events = [lineup, start("s1", 0), end("e1", 20 * MIN), goal("g", 40 * MIN, "b1", { period: 1, minute: 30 })];
    expect(codes(run(events, 50 * MIN))).toEqual(["scorer-not-on-field:g"]);
  });

  it("MG7.8 the label is the entered period and minute", () => {
    const events = [lineup, start("s1", 0), end("e1", 25 * MIN), goal("g", 40 * MIN, "p1", { period: 1, minute: 7 })];
    expect(labels(run(events, 50 * MIN))).toEqual([{ eventId: "g", period: 1, minute: 7, minuteSource: "manual" }]);
  });
});

describe("foldMatch manual-minute goals: inert period", () => {
  it("MG7.6 / MG2.3 an unplayed period warns manual-minute-period, skips the scorer check and counts", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), goal("g", 40 * MIN, "b1", { period: 2, minute: 2 })], 50 * MIN);
    expect(result.warnings).toEqual([{ code: "manual-minute-period", eventId: "g", period: 2, currentPeriod: 1, max: 2 }]);
    expect(result.score.own).toBe(1);
    expect(labels(result)).toEqual([{ eventId: "g", period: 2, minute: 2, minuteSource: "manual" }]);
  });

  it("MG7.6 a period beyond the format is inert even when it is running", () => {
    const events = [lineup, start("s1", 0), end("e1", MIN), start("s2", 2 * MIN), end("e2", 3 * MIN), start("s3", 4 * MIN), goal("g", 5 * MIN, "b1", { period: 3, minute: 1 })];
    expect(run(events, 6 * MIN).warnings.filter((warning) => warning.eventId === "g")).toEqual([
      { code: "manual-minute-period", eventId: "g", period: 3, currentPeriod: 3, max: 2 },
    ]);
  });

  it("an inert goal stays at its recorded position in goals[]", () => {
    const events = [lineup, start("s1", 0), goal("a", 5 * MIN, "p1"), goal("inert", 10 * MIN, "p2", { period: 2, minute: 1 }), goal("b", 15 * MIN, "p3")];
    expect(run(events, 20 * MIN).goals.map((entry) => entry.eventId)).toEqual(["a", "inert", "b"]);
  });

  it("an inert goal becomes effective once its period is played", () => {
    const events = [lineup, start("s1", 0), end("e1", 25 * MIN), goal("g", 26 * MIN, "b1", { period: 2, minute: 2 }), start("s2", 30 * MIN), end("e2", 55 * MIN)];
    expect(codes(run(events, 60 * MIN))).toEqual(["scorer-not-on-field:g"]);
  });
});

describe("foldMatch manual-minute goals: opponent goals", () => {
  it("MG7.7 an opponent own goal with a manual minute runs no scorer or clock check", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), ownGoal("g", 40 * MIN, { period: 1, minute: 7 })], 50 * MIN);
    expect(result.warnings).toEqual([]);
    expect(result.score).toEqual({ own: 1, opponent: 0 });
  });

  it("MG7.7 a rival goal with a manual minute emits no clock-not-running", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), conceded("c", 40 * MIN, { period: 1, minute: 7 })], 50 * MIN);
    expect(result.warnings).toEqual([]);
    expect(result.score).toEqual({ own: 0, opponent: 1 });
  });
});

describe("foldMatch manual-minute goals: goals[] in match-time order", () => {
  it("lists a late goal at its match-time place and leaves the score unaffected", () => {
    const events = [
      lineup,
      start("s1", 0),
      goal("live", 10 * MIN, "p1"),
      conceded("rival", 18 * MIN),
      end("e1", 25 * MIN),
      goal("late", 40 * MIN, "p2", { period: 1, minute: 3 }),
    ];
    const result = run(events, 50 * MIN);
    expect(result.goals.map((entry) => entry.eventId)).toEqual(["late", "live", "rival"]);
    expect(result.score).toEqual({ own: 2, opponent: 1 });
  });

  it("MC6.1 / MG4.1 a voided late goal leaves the score and goals[]", () => {
    const events = [lineup, start("s1", 0), end("e1", 25 * MIN), goal("late", 40 * MIN, "p2", { period: 1, minute: 3 }), voidOf("v", "late", 41 * MIN)];
    const result = run(events, 50 * MIN);
    expect(result.goals).toEqual([]);
    expect(result.score).toEqual({ own: 0, opponent: 0 });
    expect(result.warnings).toEqual([]);
  });

  it("MG4.1 a wrong scorer voided plus a new goal counts one goal for the new scorer", () => {
    const events = [
      lineup,
      start("s1", 0),
      end("e1", 25 * MIN),
      goal("wrong", 30 * MIN, "p2", { period: 1, minute: 3 }),
      voidOf("v", "wrong", 31 * MIN),
      goal("right", 32 * MIN, "p3", { period: 1, minute: 3 }),
    ];
    const result = run(events, 50 * MIN);
    expect(result.goals.map((entry) => [entry.eventId, entry.scorer])).toEqual([["right", "p3"]]);
  });
});
