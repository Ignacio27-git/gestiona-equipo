import { describe, expect, it } from "vitest";

import { getFormatPreset } from "@/domain/team";

import { splitCalendar } from "./calendar";
import type { Match } from "./match";

const format = getFormatPreset("F7");

/** `kickoffAt` is only an ordering key here: the split itself reads the stored Madrid-local `date`. */
function match(id: string, date: string, kickoffAt: number | null = null): Match {
  return {
    id,
    teamId: "t1",
    opponent: `Rival ${id}`,
    isHome: true,
    kitId: null,
    date,
    kickoffAt,
    round: null,
    competition: null,
    format,
  };
}

const ids = (matches: readonly Match[]) => matches.map((m) => m.id);
const at = (hour: number) => Date.UTC(2026, 11, 20, hour);

describe("splitCalendar classification", () => {
  it("puts a match scheduled today in upcoming, timed or date-only, even after kickoff (S5.1, S5.2, S5.4)", () => {
    const split = splitCalendar([match("dateOnly", "2026-12-20"), match("kicked", "2026-12-20", at(8))], "2026-12-20");
    expect(ids(split.upcoming)).toEqual(["kicked", "dateOnly"]);
    expect(split.played).toEqual([]);
  });

  it("moves a match to played once Madrid's day has changed (S5.3)", () => {
    const split = splitCalendar([match("m", "2026-12-20")], "2026-12-21");
    expect(ids(split.played)).toEqual(["m"]);
    expect(split.upcoming).toEqual([]);
  });

  it("classifies yesterday as played and tomorrow as upcoming (S5.5)", () => {
    const split = splitCalendar(
      [match("yesterday", "2026-12-19"), match("tomorrow", "2026-12-21"), match("today", "2026-12-20")],
      "2026-12-20",
    );
    expect(ids(split.played)).toEqual(["yesterday"]);
    expect(ids(split.upcoming)).toEqual(["today", "tomorrow"]);
  });

  it("compares dates across month and year boundaries lexically correct", () => {
    const split = splitCalendar([match("a", "2026-12-31"), match("b", "2027-01-01")], "2027-01-01");
    expect(ids(split.played)).toEqual(["a"]);
    expect(ids(split.upcoming)).toEqual(["b"]);
  });

  it("returns empty sections for no matches", () => {
    expect(splitCalendar([], "2026-12-20")).toEqual({ upcoming: [], played: [] });
  });
});

describe("splitCalendar ordering", () => {
  it("orders upcoming by day, then timed by time, then date-only last (S6.1)", () => {
    const split = splitCalendar(
      [
        match("d27", "2026-12-27"),
        match("d20-16", "2026-12-20", at(16)),
        match("d20-tbc", "2026-12-20"),
        match("d20-10", "2026-12-20", at(10)),
      ],
      "2026-12-01",
    );
    expect(ids(split.upcoming)).toEqual(["d20-10", "d20-16", "d20-tbc", "d27"]);
  });

  it("orders played by day descending, timed descending, date-only last (S6.2)", () => {
    const split = splitCalendar(
      [
        match("n01", "2026-11-01"),
        match("n15-12", "2026-11-15", at(12)),
        match("n15-tbc", "2026-11-15"),
        match("n15-18", "2026-11-15", at(18)),
      ],
      "2026-12-01",
    );
    expect(ids(split.played)).toEqual(["n15-18", "n15-12", "n15-tbc", "n01"]);
  });

  it("breaks remaining ties by id in both sections", () => {
    const upcoming = splitCalendar([match("b", "2026-12-20", at(10)), match("a", "2026-12-20", at(10))], "2026-12-01");
    expect(ids(upcoming.upcoming)).toEqual(["a", "b"]);
    const tbc = splitCalendar([match("z", "2026-11-01"), match("y", "2026-11-01")], "2026-12-01");
    expect(ids(tbc.played)).toEqual(["y", "z"]);
  });

  it("yields the same output for any input order (S6.3)", () => {
    const all = [
      match("a", "2026-12-20", at(16)),
      match("b", "2026-12-20"),
      match("c", "2026-12-20", at(10)),
      match("d", "2026-11-15", at(12)),
      match("e", "2026-11-15"),
      match("f", "2026-11-15", at(18)),
      match("g", "2026-12-27"),
    ];
    const expected = splitCalendar(all, "2026-12-01");
    expect(ids(expected.upcoming)).toEqual(["c", "a", "b", "g"]);
    expect(ids(expected.played)).toEqual(["f", "d", "e"]);
    const shuffled = [3, 6, 0, 5, 2, 1, 4].map((index) => all[index] as Match);
    const permutations = [[...all].reverse(), shuffled];
    for (const input of permutations) expect(splitCalendar(input, "2026-12-01")).toEqual(expected);
  });

  it("does not mutate its input", () => {
    const input = [match("b", "2026-12-21"), match("a", "2026-12-20")];
    splitCalendar(input, "2026-12-01");
    expect(ids(input)).toEqual(["b", "a"]);
  });
});

describe("splitCalendar over a minimal shape (family calendar)", () => {
  it("splits anything with an id, a date and a kickoff, keeping the caller's own fields", () => {
    const rows = [
      { id: "0", date: "2026-12-28", kickoffAt: null, opponent: "Late FC" },
      { id: "1", date: "2026-12-10", kickoffAt: null, opponent: "Past FC" },
      { id: "2", date: "2026-12-28", kickoffAt: at(9), opponent: "Early FC" },
    ];
    const split = splitCalendar(rows, "2026-12-21");
    expect(split.upcoming.map((row) => row.opponent)).toEqual(["Early FC", "Late FC"]);
    expect(split.played.map((row) => row.opponent)).toEqual(["Past FC"]);
  });
});
