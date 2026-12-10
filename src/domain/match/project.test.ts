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
