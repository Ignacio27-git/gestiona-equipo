import { describe, expect, it } from "vitest";
import { placeManualMinute, type Timeline } from "@/domain/match/place-manual-minute";
import type { MatchFormat } from "@/domain/team";

const F: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 20,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const MIN = 60_000;

/** Period 1: runs 0-10 min, paused 10-13 min, runs 13-23 min (20 min played). Period 2 starts at 100 min, runs 5 min. */
function timeline(): Timeline {
  return {
    segments: [
      { period: 1, from: 0, to: 10 * MIN },
      { period: 1, from: 13 * MIN, to: 23 * MIN },
      { period: 2, from: 100 * MIN, to: 105 * MIN },
    ],
    starts: new Map([
      [1, { at: 0, sequence: 1 }],
      [2, { at: 100 * MIN, sequence: 9 }],
    ]),
  };
}

describe("placeManualMinute", () => {
  it("places minute 1 at the start of the period", () => {
    expect(placeManualMinute(timeline(), { period: 1, minute: 1 }, F)).toEqual({ kind: "exact", at: 0, playedSeconds: 0 });
  });

  it("places an exact minute inside the first running segment", () => {
    expect(placeManualMinute(timeline(), { period: 1, minute: 6 }, F)).toEqual({
      kind: "exact",
      at: 5 * MIN,
      playedSeconds: 300,
    });
  });

  it("skips the paused gap when the offset lands after it", () => {
    // minute 12 = 11 min of running time = 1 min into the second segment (13 min wall clock + 1)
    expect(placeManualMinute(timeline(), { period: 1, minute: 12 }, F)).toEqual({
      kind: "exact",
      at: 14 * MIN,
      playedSeconds: 660,
    });
  });

  it("places the boundary minute at the end of the played time without clamping", () => {
    // minute 21 = 20:00 of a period that played exactly 20:00 (MC3.2)
    expect(placeManualMinute(timeline(), { period: 1, minute: 21 }, F)).toEqual({
      kind: "exact",
      at: 23 * MIN,
      playedSeconds: 1200,
    });
  });

  it("clamps a minute beyond the played time of a closed period", () => {
    expect(placeManualMinute(timeline(), { period: 1, minute: 30 }, F)).toEqual({
      kind: "clamped",
      at: 23 * MIN,
      playedSeconds: 1200,
    });
  });

  it("clamps to the end of the open segment (the projection instant) in an open period", () => {
    expect(placeManualMinute(timeline(), { period: 2, minute: 30 }, F)).toEqual({
      kind: "clamped",
      at: 105 * MIN,
      playedSeconds: 300,
    });
  });

  it("clamps to the period start when the period has no running time", () => {
    const empty: Timeline = { segments: [], starts: new Map([[1, { at: 7 * MIN, sequence: 1 }]]) };
    expect(placeManualMinute(empty, { period: 1, minute: 3 }, F)).toEqual({ kind: "clamped", at: 7 * MIN, playedSeconds: 0 });
    expect(placeManualMinute(empty, { period: 1, minute: 1 }, F)).toEqual({ kind: "exact", at: 7 * MIN, playedSeconds: 0 });
  });

  it("is inert for a period beyond the format", () => {
    const t: Timeline = { ...timeline(), starts: new Map([[3, { at: 200 * MIN, sequence: 20 }]]) };
    expect(placeManualMinute(t, { period: 3, minute: 1 }, F)).toEqual({ kind: "inert" });
  });

  it("is inert for a period that never started", () => {
    const t: Timeline = { segments: [], starts: new Map([[1, { at: 0, sequence: 1 }]]) };
    expect(placeManualMinute(t, { period: 2, minute: 1 }, F)).toEqual({ kind: "inert" });
  });
});
