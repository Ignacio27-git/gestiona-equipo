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
