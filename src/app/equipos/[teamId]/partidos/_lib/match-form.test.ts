import { describe, expect, it } from "vitest";

import { initialKitId, parseMatchForm } from "@/app/equipos/[teamId]/partidos/_lib/match-form";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const FULL = {
  teamId: TEAM,
  opponent: "  Atlético  ",
  venue: "home",
  date: "2026-12-20",
  time: "16:00",
  kitId: "k-home",
  round: "7",
  competition: "Liga",
  playersOnField: "7",
  periods: "2",
  periodMinutes: "25",
};

describe("parseMatchForm", () => {
  it("reads every field of the form without validating the text", () => {
    expect(parseMatchForm(form(FULL))).toEqual({
      matchId: undefined,
      opponent: "  Atlético  ",
      isHome: true,
      date: "2026-12-20",
      time: "16:00",
      kitId: "k-home",
      round: 7,
      competition: "Liga",
      format: { periods: 2, periodMinutes: 25 },
    });
  });

  it("never reads the players on the field: the team decides it, even if the field is sent", () => {
    const input = parseMatchForm(form({ ...FULL, playersOnField: "11" }));
    expect(input.format).toEqual({ periods: 2, periodMinutes: 25 });
    expect(Object.keys(input.format)).not.toContain("playersOnField");
  });

  it("reads the away venue and the id of a match being edited", () => {
    const input = parseMatchForm(form({ ...FULL, venue: "away", matchId: "m-1" }));
    expect(input.isHome).toBe(false);
    expect(input.matchId).toBe("m-1");
  });

  it("turns blank optional fields into absent values", () => {
    const input = parseMatchForm(form({ ...FULL, time: "", kitId: "", round: "  ", competition: "" }));
    expect(input.time).toBe("");
    expect(input.kitId).toBeNull();
    expect(input.round).toBeNull();
    expect(input.competition).toBe("");
  });

  it("leaves a made-up venue for the domain to refuse", () => {
    expect(parseMatchForm(form({ ...FULL, venue: "neutral" })).isHome).toBeUndefined();
    expect(parseMatchForm(form({ ...FULL, venue: "" })).isHome).toBeUndefined();
  });

  it("never guesses a number: anything that is not whole digits becomes NaN", () => {
    for (const bad of ["x", "1.5", "-1", "7a"]) {
      const input = parseMatchForm(form({ ...FULL, round: bad, periods: bad, playersOnField: bad, periodMinutes: bad }));
      expect(input.round).toBeNaN();
      expect(input.format).toEqual({ periods: Number.NaN, periodMinutes: Number.NaN });
    }
    expect(parseMatchForm(form({ ...FULL, round: "0" })).round).toBe(0);
  });

  it("copes with a missing field", () => {
    const input = parseMatchForm(form({ teamId: TEAM }));
    expect(input.opponent).toBe("");
    expect(input.date).toBe("");
    expect(input.isHome).toBeUndefined();
  });
});

describe("initialKitId", () => {
  const HOME = { id: "k-home", name: "Home" };
  const AWAY = { id: "k-away", name: "Away" };

  it("preselects the only active kit of a new match (S3.1)", () => {
    expect(initialKitId([HOME], undefined)).toBe("k-home");
  });

  it("preselects nothing with no kits or with several (S3.2, S3.3)", () => {
    expect(initialKitId([], undefined)).toBe("");
    expect(initialKitId([HOME, AWAY], undefined)).toBe("");
  });

  it("keeps what a saved match has, including no kit, instead of preselecting (S3.6)", () => {
    expect(initialKitId([HOME], { kitId: null })).toBe("");
    expect(initialKitId([HOME, AWAY], { kitId: "k-away" })).toBe("k-away");
    expect(initialKitId([HOME], { kitId: "k-archived" })).toBe("k-archived");
  });
});
