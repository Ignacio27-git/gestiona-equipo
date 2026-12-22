import { describe, expect, it } from "vitest";

import {
  averageMinutes,
  formatAverageMinutes,
  formatNumbers,
  parseStatsSort,
  sortSeasonRows,
  statsSortCode,
  totalMinutes,
  type SeasonStatsRow,
  type StatsSortMode,
} from "./presentation";

function row(name: string, kind: SeasonStatsRow["kind"], parts: Partial<SeasonStatsRow> = {}): SeasonStatsRow {
  return { key: `${kind}:${name}`, name, numbers: [], kind, matchesPlayed: 0, seconds: 0, goals: 0, ...parts };
}

const names = (rows: readonly SeasonStatsRow[]): string[] => rows.map((entry) => entry.name);

describe("parseStatsSort and statsSortCode", () => {
  it("reads every documented code, with the first-tap default direction", () => {
    expect(parseStatsSort("manual")).toEqual({ column: "manual" });
    expect(parseStatsSort("nombre")).toEqual({ column: "name", direction: "asc" });
    expect(parseStatsSort("partidos")).toEqual({ column: "matches", direction: "desc" });
    expect(parseStatsSort("minutos")).toEqual({ column: "minutes", direction: "desc" });
    expect(parseStatsSort("media")).toEqual({ column: "average", direction: "desc" });
    expect(parseStatsSort("goles")).toEqual({ column: "goals", direction: "desc" });
  });

  it("reads an explicit direction suffix", () => {
    expect(parseStatsSort("goles-asc")).toEqual({ column: "goals", direction: "asc" });
    expect(parseStatsSort("goles-desc")).toEqual({ column: "goals", direction: "desc" });
    expect(parseStatsSort("nombre-desc")).toEqual({ column: "name", direction: "desc" });
    expect(parseStatsSort("media-asc")).toEqual({ column: "average", direction: "asc" });
  });

  it("falls back to manual order for anything it does not know, without throwing", () => {
    for (const value of ["banana", "", "goles-up", "-desc", "GOLES", "manual-asc", "constructor", "toString-asc", "__proto__", undefined, null, 7, {}, ["goles"]]) {
      expect(parseStatsSort(value)).toEqual({ column: "manual" });
    }
  });

  it("writes the code that reads back to the same mode", () => {
    const modes: StatsSortMode[] = [
      { column: "manual" },
      { column: "name", direction: "asc" },
      { column: "name", direction: "desc" },
      { column: "matches", direction: "desc" },
      { column: "minutes", direction: "asc" },
      { column: "average", direction: "desc" },
      { column: "goals", direction: "asc" },
    ];
    expect(modes.map(statsSortCode)).toEqual([
      "manual",
      "nombre-asc",
      "nombre-desc",
      "partidos-desc",
      "minutos-asc",
      "media-desc",
      "goles-asc",
    ]);
    for (const mode of modes) expect(parseStatsSort(statsSortCode(mode))).toEqual(mode);
  });
});

describe("sortSeasonRows", () => {
  const squad = [
    row("Ana", "player", { matchesPlayed: 2, seconds: 3000, goals: 1 }),
    row("Beto", "player", { matchesPlayed: 2, seconds: 6000, goals: 3 }),
    row("Cris", "player", { matchesPlayed: 0, seconds: 0, goals: 0 }),
    row("Dani", "player", { matchesPlayed: 1, seconds: 3000, goals: 3 }),
  ];
  const archived = [row("Yago", "archived", { goals: 9, seconds: 9000, matchesPlayed: 1 }), row("Xavi", "archived", { goals: 1 })];
  const guests = [row("Zoe", "guest", { goals: 5, seconds: 5000, matchesPlayed: 1 }), row("Gus", "guest", { goals: 0 })];
  const all = [...squad, ...archived, ...guests];

  it("keeps the squad in its given manual order, then archived and then guests alphabetically", () => {
    expect(names(sortSeasonRows(all, { column: "manual" }))).toEqual(["Ana", "Beto", "Cris", "Dani", "Xavi", "Yago", "Gus", "Zoe"]);
  });

  it("sorts a numeric column descending on the first tap and ascending on the second (S-TS-12)", () => {
    expect(names(sortSeasonRows(squad, { column: "goals", direction: "desc" }))).toEqual(["Beto", "Dani", "Ana", "Cris"]);
    expect(names(sortSeasonRows(squad, { column: "goals", direction: "asc" }))).toEqual(["Cris", "Ana", "Beto", "Dani"]);
  });

  it("breaks ties by the manual order in both directions", () => {
    // Beto and Dani tie on 3 goals; Beto comes first in the squad order either way.
    expect(names(sortSeasonRows(squad, { column: "goals", direction: "desc" })).slice(0, 2)).toEqual(["Beto", "Dani"]);
    expect(names(sortSeasonRows(squad, { column: "goals", direction: "asc" })).slice(-2)).toEqual(["Beto", "Dani"]);
  });

  it("sorts by matches and by minutes", () => {
    expect(names(sortSeasonRows(squad, { column: "matches", direction: "desc" }))).toEqual(["Ana", "Beto", "Dani", "Cris"]);
    expect(names(sortSeasonRows(squad, { column: "minutes", direction: "desc" }))).toEqual(["Beto", "Ana", "Dani", "Cris"]);
  });

  it("sorts the average by whole minutes and keeps rows without matches last in both directions", () => {
    // Ana 3000/2 = 1500 s = 25 min; Beto 50 min; Dani 50 min; Cris has no average.
    expect(names(sortSeasonRows(squad, { column: "average", direction: "desc" }))).toEqual(["Beto", "Dani", "Ana", "Cris"]);
    expect(names(sortSeasonRows(squad, { column: "average", direction: "asc" }))).toEqual(["Ana", "Beto", "Dani", "Cris"]);
  });

  it("sorts the name column A to Z and Z to A", () => {
    const shuffled = [squad[2]!, squad[0]!, squad[3]!, squad[1]!];
    expect(names(sortSeasonRows(shuffled, { column: "name", direction: "asc" }))).toEqual(["Ana", "Beto", "Cris", "Dani"]);
    expect(names(sortSeasonRows(shuffled, { column: "name", direction: "desc" }))).toEqual(["Dani", "Cris", "Beto", "Ana"]);
  });

  it("always puts archived then guests last and alphabetical, whatever the sort (S-TS-11)", () => {
    const modes: StatsSortMode[] = [
      { column: "manual" },
      { column: "name", direction: "desc" },
      { column: "goals", direction: "desc" },
      { column: "minutes", direction: "asc" },
      { column: "average", direction: "desc" },
    ];
    for (const mode of modes) {
      expect(names(sortSeasonRows(all, mode)).slice(-4)).toEqual(["Xavi", "Yago", "Gus", "Zoe"]);
    }
  });

  it("does not change which rows exist and does not mutate its input", () => {
    const before = names(all);
    const sorted = sortSeasonRows(all, { column: "goals", direction: "desc" });
    expect(sorted).toHaveLength(all.length);
    expect([...names(sorted)].sort()).toEqual([...before].sort());
    expect(names(all)).toEqual(before);
  });
});

describe("minutes formatting", () => {
  it("floors the total to whole minutes", () => {
    expect(totalMinutes(2140)).toBe(35);
    expect(totalMinutes(59)).toBe(0);
  });

  it("floors the average per match played (S-TS-1)", () => {
    expect(averageMinutes(row("P", "player", { matchesPlayed: 2, seconds: 2140 }))).toBe(17);
    expect(averageMinutes(row("P", "player", { matchesPlayed: 3, seconds: 600 }))).toBe(3);
  });

  it("has no average without matches and shows a dash instead of 0, NaN or Infinity (S-TS-6)", () => {
    const none = row("Z", "player", { matchesPlayed: 0, seconds: 0 });
    expect(averageMinutes(none)).toBeNull();
    expect(formatAverageMinutes(none)).toBe("—");
    expect(formatAverageMinutes(row("P", "player", { matchesPlayed: 2, seconds: 2140 }))).toBe("17");
  });
});

describe("formatNumbers", () => {
  it("joins the numbers of the active kits with a slash (S-TS-9)", () => {
    expect(formatNumbers([7, 10])).toBe("7 / 10");
    expect(formatNumbers([9])).toBe("9");
  });

  it("is empty when there are none, as for guests", () => {
    expect(formatNumbers([])).toBe("");
  });
});
