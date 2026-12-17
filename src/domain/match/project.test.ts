import { describe, expect, it } from "vitest";
import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import { projectMatch } from "@/domain/match/project";
import { recorded } from "@/domain/match/test-helpers";
import type { MatchFormat } from "@/domain/team";

const F7: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const MIN = 60_000;
const T0 = 1_700_000_000_000;

const at = (minutes: number): number => T0 + minutes * MIN;
const start = (id: string, minutes: number): MatchEvent => ({ id, at: at(minutes), type: "period-started" });
const pause = (id: string, minutes: number): MatchEvent => ({ id, at: at(minutes), type: "clock-paused" });
const resume = (id: string, minutes: number): MatchEvent => ({ id, at: at(minutes), type: "clock-resumed" });
const end = (id: string, minutes: number): MatchEvent => ({ id, at: at(minutes), type: "period-ended" });
const voidOf = (id: string, targetId: string, minutes: number): MatchEvent => ({ id, at: at(minutes), type: "void", targetId });
const sub = (id: string, minutes: number, outPlayerId: string, inPlayerId: string): MatchEvent => ({
  id,
  at: at(minutes),
  type: "substitution",
  outPlayerId,
  inPlayerId,
});

const STARTERS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7"];
const LINEUP: MatchEvent = { id: "lineup", at: at(-5), type: "lineup-set", starters: STARTERS, bench: ["b1", "b2", "b3"] };

/** Full seven-a-side match: two periods, one pause in period 1, three substitutions. */
const FULL_MATCH: MatchEvent[] = [
  LINEUP,
  start("p1", 0),
  sub("sub1", 5, "s1", "b1"),
  pause("pause1", 10),
  resume("resume1", 12),
  sub("sub2", 20, "s2", "b2"),
  end("end1", 27),
  start("p2", 40),
  sub("sub3", 50, "b1", "b3"),
  end("end2", 65),
];

function projectOk(events: readonly RecordedEvent[], now: number, format: MatchFormat = F7) {
  const result = projectMatch(events, format, now);
  if (!result.ok) throw new Error(`unexpected projection errors: ${JSON.stringify(result.error)}`);
  return result.value;
}

function secondsByPlayer(events: readonly RecordedEvent[], now: number): Record<string, number> {
  return Object.fromEntries(projectOk(events, now).players.map(({ playerId, seconds }) => [playerId, seconds]));
}

describe("projectMatch acceptance: full seven-a-side match", () => {
  const log = recorded(FULL_MATCH);

  it("derives hand-computed clock and period totals", () => {
    const projection = projectOk(log, at(70));
    expect(projection.clock).toEqual({ period: 2, state: "ended", elapsedSeconds: 1500 });
    expect(projection.periods).toEqual([
      { number: 1, elapsedSeconds: 1500, ended: true },
      { number: 2, elapsedSeconds: 1500, ended: true },
    ]);
    expect(projection.totalElapsedSeconds).toBe(3000);
    expect(projection.warnings).toEqual([]);
  });

  it("derives hand-computed seconds for every called-up player", () => {
    expect(secondsByPlayer(log, at(70))).toEqual({
      s1: 300,
      s2: 1080,
      s3: 3000,
      s4: 3000,
      s5: 3000,
      s6: 3000,
      s7: 3000,
      b1: 1800,
      b2: 1920,
      b3: 900,
    });
    expect(projectOk(log, at(70)).calledUp).toEqual([...STARTERS, "b1", "b2", "b3"]);
  });

  it("spreads exactly seven players over the whole match", () => {
    const total = projectOk(log, at(70)).players.reduce((sum, player) => sum + player.seconds, 0);
    expect(total).toBe(3000 * 7);
  });

  it("gives the same projection for any now once the log is closed", () => {
    expect(projectOk(log, at(66))).toEqual(projectOk(log, at(10_000)));
    expect(projectOk(log, 0)).toEqual(projectOk(log, at(70)));
  });

  it("does not depend on the order of the stored array", () => {
    expect(projectOk([...log].reverse(), at(70))).toEqual(projectOk(log, at(70)));
  });

  it("is deterministic and deeply frozen", () => {
    const first = projectOk(log, at(70));
    expect(projectOk(log, at(70))).toEqual(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.players)).toBe(true);
    expect(Object.isFrozen(first.players[0]?.stints)).toBe(true);
    expect(Object.isFrozen(first.clock)).toBe(true);
  });
});

describe("projectMatch formation invariance (S16)", () => {
  const withPair: MatchEvent = {
    ...LINEUP,
    formationId: "f7-3-2-1",
    slots: STARTERS.map((playerId, index) => ({ slotId: ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"][index] as string, playerId })),
  };
  const rest = [start("s1", 0), pause("p1", 10), resume("r1", 12), end("e1", 30)];

  it("derives identical minutes, score and warnings with and without the formation pair", () => {
    const plain = projectOk(recorded([LINEUP, ...rest]), at(40));
    const formed = projectOk(recorded([withPair, ...rest]), at(40));
    const { layout: formedLayout, ...formedRest } = formed;
    const { layout: plainLayout, ...plainRest } = plain;
    expect(formedRest).toEqual(plainRest);
    expect(plainLayout).toBeNull();
    expect(formedLayout?.formationId).toBe("f7-3-2-1");
  });
});

describe("projectMatch open match", () => {
  it("uses now only to close the running segment", () => {
    const log = recorded([LINEUP, start("p1", 0)]);
    expect(projectOk(log, at(3)).clock).toEqual({ period: 1, state: "running", elapsedSeconds: 180 });
    expect(secondsByPlayer(log, at(3)).s1).toBe(180);
    expect(projectOk(log, at(6)).clock.elapsedSeconds).toBe(360);
  });
});

describe("projectMatch errors", () => {
  it("returns structural faults of the stored log as errors", () => {
    const log = recorded([start("p1", 0), { ...end("p1", 5) }]);
    expect(projectMatch(log, F7, at(10))).toEqual({
      ok: false,
      error: [{ field: "eventId", code: "duplicate", eventId: "p1", index: 1 }],
    });
    const badInstant = recorded([{ ...start("p1", 0), at: 1.5 }]);
    expect(projectMatch(badInstant, F7, at(10)).ok).toBe(false);
  });

  it("rejects a non-integer now", () => {
    const log = recorded([start("p1", 0)]);
    expect(projectMatch(log, F7, Number.NaN)).toEqual({ ok: false, error: [{ field: "now", code: "not-integer" }] });
    expect(projectMatch(log, F7, 1.5).ok).toBe(false);
  });
});

describe("projectMatch stored conflicts never fail", () => {
  it("ignores a stored void that undoes a period end after the next period started", () => {
    const log = recorded([LINEUP, start("p1", 0), end("end1", 25), start("p2", 40), voidOf("undo", "end1", 41)]);
    const projection = projectOk(log, at(50));
    expect(projection.warnings).toEqual([{ code: "void-ignored", eventId: "undo" }]);
    expect(projection.periods).toEqual([
      { number: 1, elapsedSeconds: 1500, ended: true },
      { number: 2, elapsedSeconds: 600, ended: false },
    ]);
    expect(projection.clock).toEqual({ period: 2, state: "running", elapsedSeconds: 600 });
  });

  it("ignores the void-of-void that would reactivate a locked period end", () => {
    const log = recorded([
      LINEUP,
      start("p1", 0),
      end("end1", 25),
      voidOf("undo", "end1", 26),
      start("p2", 40),
      voidOf("redo", "undo", 41),
    ]);
    const projection = projectOk(log, at(50));
    expect(projection.warnings.filter((warning) => warning.code === "void-ignored")).toEqual([
      { code: "void-ignored", eventId: "redo" },
    ]);
  });

  it("keeps a period-end undo that was valid when it was stored", () => {
    const log = recorded([LINEUP, start("p1", 0), end("end1", 25), voidOf("undo", "end1", 26), start("p2", 40)]);
    const projection = projectOk(log, at(45));
    expect(projection.warnings.some((warning) => warning.code === "void-ignored")).toBe(false);
    expect(projection.warnings).toEqual([{ code: "period-state", eventId: "p2" }]);
  });

  it("reports a void of an unknown event and a stored late lineup as warnings", () => {
    const late: MatchEvent = { id: "late", at: at(3), type: "lineup-set", starters: ["x"], bench: [] };
    const log = recorded([LINEUP, start("p1", 0), voidOf("ghost", "nope", 1), late]);
    const warnings = projectOk(log, at(5)).warnings;
    expect(warnings).toContainEqual({ code: "void-ignored", eventId: "ghost" });
    expect(warnings).toContainEqual({ code: "lineup-after-start", eventId: "late" });
  });
});

describe("projectMatch score and goals", () => {
  const goal = (id: string, minutes: number, scorer: string, extra: object = {}): MatchEvent =>
    ({ id, at: at(minutes), type: "goal-scored", scorer, ...extra }) as MatchEvent;
  const conceded = (id: string, minutes: number): MatchEvent => ({ id, at: at(minutes), type: "opponent-goal-scored" });
  const ownGoal = (id: string, minutes: number): MatchEvent => ({
    id,
    at: at(minutes),
    type: "goal-scored",
    opponentOwnGoal: true,
  });
  const base = [LINEUP, start("p1", 0)];

  it("derives the score and goals list end to end, counting an opponent own goal for us", () => {
    const log = recorded([...base, goal("g1", 3, "s1"), conceded("c1", 8), ownGoal("o1", 12), goal("g2", 20, "guest-1")]);
    const projection = projectOk(log, at(30));
    expect(projection.score).toEqual({ own: 3, opponent: 1 });
    expect(projection.goals.map(({ eventId, side, scorer, opponentOwnGoal, period, minute }) => [eventId, side, scorer, opponentOwnGoal, period, minute])).toEqual([
      ["g1", "own", "s1", false, 1, 4],
      ["c1", "opponent", null, false, 1, 9],
      ["o1", "own", null, true, 1, 13],
      ["g2", "own", "guest-1", false, 1, 21],
    ]);
  });

  it("exposes no per-player tally or assist fields", () => {
    const projection = projectOk(recorded([...base, goal("g1", 3, "s1")]), at(30));
    expect(Object.keys(projection.goals[0] ?? {}).sort()).toEqual(
      ["eventId", "minute", "minuteSource", "opponentOwnGoal", "period", "scorer", "side"].sort(),
    );
    expect(Object.keys(projection).sort()).toEqual(
      ["calledUp", "clock", "goals", "layout", "onField", "periods", "players", "score", "starters", "totalElapsedSeconds", "warnings"].sort(),
    );
    expect(projection.players.every((player) => !("goals" in player) && !("assists" in player))).toBe(true);
  });

  it("removes a voided goal from the score and the list, then restores it with a void of the void", () => {
    const goals = [goal("g1", 3, "s1"), conceded("c1", 8)];
    const voided = projectOk(recorded([...base, ...goals, voidOf("v1", "g1", 9)]), at(30));
    expect(voided.score).toEqual({ own: 0, opponent: 1 });
    expect(voided.goals.map((entry) => entry.eventId)).toEqual(["c1"]);
    const voidedOpponent = projectOk(recorded([...base, ...goals, voidOf("v1", "c1", 9)]), at(30));
    expect(voidedOpponent.score).toEqual({ own: 1, opponent: 0 });
    const restored = projectOk(recorded([...base, ...goals, voidOf("v1", "g1", 9), voidOf("v2", "v1", 10)]), at(30));
    expect(restored.score).toEqual({ own: 1, opponent: 1 });
    expect(restored.goals.map((entry) => entry.eventId)).toEqual(["g1", "c1"]);
  });

  it("emits no warnings for a voided goal and brings them back when reactivated", () => {
    const warns = [pause("pa", 5), goal("g1", 6, "b1")];
    const voided = projectOk(recorded([...base, ...warns, voidOf("v1", "g1", 7)]), at(30));
    expect(voided.warnings).toEqual([]);
    const active = projectOk(recorded([...base, ...warns]), at(30));
    expect(active.warnings.map((warning) => warning.code)).toEqual(["clock-not-running", "scorer-not-on-field"]);
    const restored = projectOk(recorded([...base, ...warns, voidOf("v1", "g1", 7), voidOf("v2", "v1", 8)]), at(30));
    expect(restored.warnings.map((warning) => warning.code)).toEqual(["clock-not-running", "scorer-not-on-field"]);
  });

  it("corrects a wrong scorer with a void plus a new goal", () => {
    const log = recorded([...base, goal("g1", 3, "s1"), voidOf("v1", "g1", 4), goal("g2", 5, "s2")]);
    const projection = projectOk(log, at(30));
    expect(projection.score).toEqual({ own: 1, opponent: 0 });
    expect(projection.goals.map((entry) => [entry.eventId, entry.scorer])).toEqual([["g2", "s2"]]);
  });

  it("ignores a stored goal with broken attribution end to end", () => {
    const broken = { id: "bad", at: at(2), type: "goal-scored" } as MatchEvent;
    const projection = projectOk(recorded([...base, broken, goal("g1", 3, "s1")]), at(10));
    expect(projection.score).toEqual({ own: 1, opponent: 0 });
    expect(projection.warnings).toEqual([{ code: "goal-ignored", eventId: "bad" }]);
  });

  it("is deterministic, order independent and deeply frozen", () => {
    const log = recorded([...base, goal("g1", 3, "s1"), conceded("c1", 8)]);
    const first = projectOk(log, at(30));
    expect(projectOk(log, at(30))).toEqual(first);
    expect(projectOk([...log].reverse(), at(30))).toEqual(first);
    expect(Object.isFrozen(first.score)).toBe(true);
    expect(Object.isFrozen(first.goals)).toBe(true);
    expect(Object.isFrozen(first.goals[0])).toBe(true);
  });
});
