import { describe, expect, it } from "vitest";
import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import { foldMatch } from "@/domain/match/fold";
import { projectMatch } from "@/domain/match/project";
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

function runRecorded(log: readonly RecordedEvent[], now: number, format: MatchFormat = F25) {
  return foldMatch(resolveVoids(log).events, format, now);
}

function run(events: readonly MatchEvent[], now: number, format: MatchFormat = F25) {
  return runRecorded(recorded(events), now, format);
}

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
const late = (
  id: string,
  at: number,
  outPlayerId: string,
  inPlayerId: string,
  period: number,
  minute: number,
): MatchEvent => ({ id, at, type: "late-substitution", outPlayerId, inPlayerId, minute: { period, minute } });
const voidOf = (id: string, targetId: string, at: number): MatchEvent => ({ id, at, type: "void", targetId });

type Folded = Pick<ReturnType<typeof run>, "players">;
const secondsOf = (result: Folded) => Object.fromEntries(result.players.map((player) => [player.playerId, player.seconds]));
const stintsOf = (result: Folded, playerId: string) =>
  result.players.find((player) => player.playerId === playerId)?.stints;

describe("foldMatch late substitutions: placement (MC2)", () => {
  it("MC2.1 / MC2.3 credits and debits minutes when recorded after the period ended", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 40 * MIN, "p1", "b1", 1, 11)], 50 * MIN);
    expect(secondsOf(result).p1).toBe(600);
    expect(secondsOf(result).b1).toBe(900);
    expect(stintsOf(result, "p1")).toEqual([{ in: 0, out: 10 * MIN }]);
    expect(stintsOf(result, "b1")).toEqual([{ in: 10 * MIN, out: null }]);
    expect(result.warnings).toEqual([]);
  });

  it("MC2.2 placement ignores pauses (running time, not wall clock)", () => {
    const result = run(
      [
        lineup,
        start("s1", 0),
        pause("p", 8 * MIN),
        resume("r", 11 * MIN),
        end("e1", 28 * MIN),
        late("L", 40 * MIN, "p1", "b1", 1, 11),
      ],
      50 * MIN,
    );
    expect(secondsOf(result).p1).toBe(600);
    expect(secondsOf(result).b1).toBe(900);
    expect(stintsOf(result, "p1")).toEqual([{ in: 0, out: 13 * MIN }]);
  });

  it("MC2.4 the recorded instant only orders, never places", () => {
    const early = run([lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 26 * MIN, "p1", "b1", 1, 5)], 30 * MIN);
    const lateAt = run([lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 900 * MIN, "p1", "b1", 1, 5)], 30 * MIN);
    expect(secondsOf(early).p1).toBe(240);
    expect(secondsOf(lateAt)).toEqual(secondsOf(early));
  });

  it("places a late substitution in an open period against now", () => {
    const result = run([lineup, start("s1", 0), late("L", 6 * MIN, "p1", "b1", 1, 3)], 8 * MIN);
    expect(secondsOf(result).p1).toBe(120);
    expect(secondsOf(result).b1).toBe(360);
  });

  it("fixes the chain: a later live substitution no longer warns", () => {
    const events = [lineup, start("s1", 0), sub("S", 5 * MIN, "b1", "b2"), end("e1", 25 * MIN)];
    expect(run(events, 30 * MIN).warnings).toEqual([
      { code: "out-not-on-field", eventId: "S" },
      { code: "too-many-on-field", eventId: "S", expected: 7, actual: 8 },
    ]);
    const fixed = run([...events, late("L", 40 * MIN, "p1", "b1", 1, 3)], 50 * MIN);
    expect(fixed.warnings).toEqual([]);
    expect(stintsOf(fixed, "b1")).toEqual([{ in: 2 * MIN, out: 5 * MIN }]);
    expect(stintsOf(fixed, "b2")).toEqual([{ in: 5 * MIN, out: null }]);
  });
});

describe("foldMatch late substitutions: clamp and inert periods (MC3, MC4)", () => {
  const F20: MatchFormat = { ...F25, periodMinutes: 20 };

  it("MC3.1 clamps a minute beyond the played time and warns", () => {
    const result = run([lineup, start("s1", 0), end("e1", 20 * MIN), late("L", 30 * MIN, "p1", "b1", 1, 30)], 40 * MIN, F20);
    expect(result.warnings).toEqual([{ code: "late-substitution-clamped", eventId: "L", period: 1, minute: 30, playedSeconds: 1200 }]);
    expect(secondsOf(result).p1).toBe(1200);
    expect(secondsOf(result).b1).toBe(0);
  });

  it("MC3.2 minute 21 of a 20:00 period is the boundary, not a clamp", () => {
    const result = run([lineup, start("s1", 0), end("e1", 20 * MIN), late("L", 30 * MIN, "p1", "b1", 1, 21)], 40 * MIN, F20);
    expect(result.warnings).toEqual([]);
    expect(secondsOf(result).p1).toBe(1200);
  });

  it("clamps to now in an open period", () => {
    const result = run([lineup, start("s1", 0), late("L", 6 * MIN, "p1", "b1", 1, 30)], 5 * MIN);
    expect(result.warnings).toEqual([{ code: "late-substitution-clamped", eventId: "L", period: 1, minute: 30, playedSeconds: 300 }]);
    expect(secondsOf(result).p1).toBe(300);
    expect(secondsOf(result).b1).toBe(0);
  });

  it("MC4.1 stores and ignores a period beyond the format", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 30 * MIN, "p1", "b1", 3, 2)], 40 * MIN);
    expect(result.warnings).toEqual([{ code: "late-substitution-period", eventId: "L", period: 3, max: 2 }]);
    expect(secondsOf(result).p1).toBe(1500);
    expect(secondsOf(result).b1).toBe(0);
  });

  it("MC4.2 an unstarted period is inert until it is played", () => {
    const base = [lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 30 * MIN, "p1", "b1", 2, 11)];
    const before = run(base, 40 * MIN);
    expect(before.warnings).toEqual([{ code: "late-substitution-period", eventId: "L", period: 2, max: 2 }]);
    expect(secondsOf(before).b1).toBe(0);

    const played = run([...base, start("s2", 60 * MIN), end("e2", 85 * MIN)], 100 * MIN);
    expect(played.warnings).toEqual([]);
    expect(secondsOf(played).p1).toBe(1500 + 600);
    expect(secondsOf(played).b1).toBe(900);
  });

  it("does not count an inert late substitution as a substitution", () => {
    const limited: MatchFormat = { ...F25, substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 1 } } };
    const result = run(
      [lineup, start("s1", 0), late("L", 1 * MIN, "p1", "b1", 3, 2), sub("S", 2 * MIN, "p2", "b2")],
      5 * MIN,
      limited,
    );
    expect(result.warnings).toEqual([{ code: "late-substitution-period", eventId: "L", period: 3, max: 2 }]);
  });

  it("AD5 ignores a stored minute that is not valid", () => {
    const bad = late("L", 30 * MIN, "p1", "b1", 0, 5);
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), bad], 40 * MIN);
    expect(result.warnings).toEqual([{ code: "manual-minute-ignored", eventId: "L" }]);
    expect(secondsOf(result).p1).toBe(1500);
  });
});

describe("foldMatch late substitutions: rules at the placed instant (MC5)", () => {
  it("MC5.1 warns out-not-on-field and still brings the player in", () => {
    const result = run([lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 30 * MIN, "b2", "b1", 1, 11)], 40 * MIN);
    expect(result.warnings).toEqual([{ code: "out-not-on-field", eventId: "L" }, { code: "too-many-on-field", eventId: "L", expected: 7, actual: 8 }]);
    expect(secondsOf(result).b1).toBe(900);
  });

  it("MC5.2 warns reentry when the player already left", () => {
    const noReentry: MatchFormat = { ...F25, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" } } };
    const result = run(
      [lineup, start("s1", 0), sub("S", 5 * MIN, "p1", "b1"), end("e1", 25 * MIN), late("L", 30 * MIN, "b1", "p1", 1, 11)],
      40 * MIN,
      noReentry,
    );
    expect(result.warnings).toEqual([{ code: "reentry", eventId: "L" }]);
  });

  it("MC5.3 counts against the substitution maximum at the placed instant", () => {
    const limited: MatchFormat = { ...F25, substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 1 } } };
    const result = run(
      [lineup, start("s1", 0), sub("S", 5 * MIN, "p2", "b2"), end("e1", 25 * MIN), late("L", 30 * MIN, "p1", "b1", 1, 11)],
      40 * MIN,
      limited,
    );
    expect(result.warnings).toEqual([{ code: "max-substitutions", eventId: "L", max: 1, count: 2 }]);
  });

  it("charges the maximum to the later event when the late substitution lands first", () => {
    const limited: MatchFormat = { ...F25, substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 1 } } };
    const result = run(
      [lineup, start("s1", 0), sub("S", 5 * MIN, "p2", "b2"), end("e1", 25 * MIN), late("L", 30 * MIN, "p1", "b1", 1, 3)],
      40 * MIN,
      limited,
    );
    expect(result.warnings).toEqual([{ code: "max-substitutions", eventId: "S", max: 1, count: 2 }]);
  });
});

describe("foldMatch late substitutions: merge order (AD6)", () => {
  it("lands a placed event stored before its period started after that period-started", () => {
    // sequence order: lineup(1), late(2) for period 1, period-started(3), end(4)
    const result = run([lineup, late("L", 0, "p1", "b1", 1, 5), start("s1", 0), end("e1", 25 * MIN)], 30 * MIN);
    expect(result.warnings).toEqual([]);
    expect(secondsOf(result).p1).toBe(240);
    expect(secondsOf(result).b1).toBe(1260);
  });

  it("orders non-placed events before placed ones at the same instant", () => {
    // Minute 1 of period 2 is the period-start instant (60 min). The late sub is stored before that
    // period-started, so it must land after it; both players leave exactly at 60 min.
    const events = [
      lineup,
      start("s1", 0),
      end("e1", 25 * MIN),
      late("L", 70 * MIN, "p1", "b1", 2, 1),
      start("s2", 60 * MIN),
      sub("S", 60 * MIN, "p2", "b2"),
      end("e2", 85 * MIN),
    ];
    const result = run(events, 90 * MIN);
    expect(result.warnings).toEqual([]);
    expect(stintsOf(result, "p2")?.at(-1)).toEqual({ in: 0, out: 60 * MIN });
    expect(stintsOf(result, "p1")?.at(-1)).toEqual({ in: 0, out: 60 * MIN });
  });

  it("does not depend on the store order of independent events", () => {
    const a = run([lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 30 * MIN, "p1", "b1", 1, 11)], 40 * MIN);
    const b = run([lineup, late("L", 30 * MIN, "p1", "b1", 1, 11), start("s1", 0), end("e1", 25 * MIN)], 40 * MIN);
    expect(secondsOf(b)).toEqual(secondsOf(a));
  });
});

describe("foldMatch late substitutions: void and projection (MC6, MC9)", () => {
  it("MC6.3 / MC6.7 a voided late substitution reverts minutes and emits no warnings", () => {
    const base = [lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 30 * MIN, "b2", "b1", 1, 11)];
    expect(run(base, 40 * MIN).warnings.length).toBeGreaterThan(0);
    const voided = run([...base, voidOf("V", "L", 31 * MIN)], 40 * MIN);
    expect(voided.warnings).toEqual([]);
    expect(secondsOf(voided).b1).toBe(0);
    expect(secondsOf(voided).p1).toBe(1500);
  });

  it("MC9.1 projects a stored late substitution", () => {
    const log = recorded([lineup, start("s1", 0), end("e1", 25 * MIN), late("L", 30 * MIN, "p1", "b1", 1, 11)]);
    const projection = projectMatch(log, F25, 40 * MIN);
    expect(projection.ok).toBe(true);
    if (!projection.ok) return;
    expect(secondsOf(projection.value)).toMatchObject({ p1: 600, b1: 900 });
  });
});
