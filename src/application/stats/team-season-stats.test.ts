import { describe, expect, it } from "vitest";

import { saveMatch } from "@/application/match/save-match";
import { archiveMatch } from "@/application/match/archive-match";
import { MalformedEventLogError } from "@/application/match/event-store";
import type { LiveMatchDeps } from "@/application/match/live-ports";
import type { Match, MatchEvent, RecordedEvent } from "@/domain/match";
import { COACH, liveSetup } from "@/infrastructure/memory/match-fixture";

import type { SeasonStatsRow } from "./presentation";
import { getTeamSeasonStats } from "./team-season-stats";

type Setup = Awaited<ReturnType<typeof liveSetup>>;

const MIN = 60_000;

async function newMatch(s: Setup, opponent = "Rival"): Promise<Match> {
  const result = await saveMatch(s.deps, COACH, { teamId: s.teamId, opponent, isHome: true, date: "2026-12-20", time: "11:00" });
  if (!result.ok) throw new Error(`fixture failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

async function append(s: Setup, match: Match, events: readonly MatchEvent[]): Promise<void> {
  for (const event of events) {
    const stored = await s.events.append(match.id, event);
    if (!stored.ok) throw new Error(`fixture failed: ${JSON.stringify(stored.error)}`);
  }
}

/** Two periods of 25 minutes (the fixture format): p1 0-25, p2 30-55, plus the extra events given. */
function twoPeriods(lineup: { starters: string[]; bench: string[] }, middle: MatchEvent[] = [], endSecondAt = 55 * MIN): MatchEvent[] {
  return [
    { id: "l", at: 0, type: "lineup-set", ...lineup },
    { id: "s1", at: 0, type: "period-started" },
    { id: "e1", at: 25 * MIN, type: "period-ended" },
    { id: "s2", at: 30 * MIN, type: "period-started" },
    ...middle,
    { id: "e2", at: endSecondAt, type: "period-ended" },
  ];
}

async function addPlayers(s: Setup, names: readonly string[], shirtNumbers: Record<string, number> = {}) {
  for (const id of names) {
    await s.squad.savePlayer(s.teamId, { id, teamId: s.teamId, name: id.toUpperCase(), shirtNumbers: id === "a" ? shirtNumbers : {} });
  }
}

const stats = (s: Setup, input: Partial<Parameters<typeof getTeamSeasonStats>[2]> = {}) =>
  getTeamSeasonStats(s.deps, COACH, { teamId: s.teamId, ...input });

async function viewOf(s: Setup, input: Partial<Parameters<typeof getTeamSeasonStats>[2]> = {}) {
  const result = await stats(s, input);
  if (!result.ok) throw new Error(`expected a view: ${JSON.stringify(result.error)}`);
  return result.value;
}

const byName = (rows: readonly SeasonStatsRow[], name: string): SeasonStatsRow => {
  const found = rows.find((row) => row.name === name);
  if (found === undefined) throw new Error(`no row ${name}: ${rows.map((row) => row.name).join(",")}`);
  return found;
};

describe("getTeamSeasonStats", () => {
  it("lists the whole active squad in manual order, zeros included, when nothing was played (S-TS-10, S-TS-15)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a", "b", "c"]);
    const view = await viewOf(s);
    expect(view.team).toEqual({ id: s.teamId, name: "Benjamín" });
    expect(view.countedMatches).toBe(0);
    expect(view.skippedMatches).toBe(0);
    expect(view.sort).toEqual({ column: "manual" });
    expect(view.rows.map((row) => [row.name, row.kind, row.matchesPlayed, row.seconds, row.goals])).toEqual([
      ["A", "player", 0, 0, 0],
      ["B", "player", 0, 0, 0],
      ["C", "player", 0, 0, 0],
    ]);
  });

  it("sums minutes, matches and goals over two finished matches and keeps a squad player with no match at zero", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a", "b", "c"]);
    const one = await newMatch(s);
    await append(s, one, twoPeriods({ starters: ["a", "b"], bench: ["c"] }, [
      { id: "g1", at: 31 * MIN, type: "goal-scored", scorer: "a" },
      { id: "sub", at: 40 * MIN, type: "substitution", outPlayerId: "b", inPlayerId: "c" },
    ]));
    const two = await newMatch(s, "Otro");
    await append(s, two, twoPeriods({ starters: ["a"], bench: [] }, [], 30 * MIN + 910_000).map((event) =>
      event.id === "e1" ? { ...event, at: 20 * MIN + 30_000 } : event,
    ));

    const view = await viewOf(s);

    expect(view.countedMatches).toBe(2);
    // a: 3000 s (m1) + 1230 s + 910 s (m2); b: 25 min + 10 min; c: 15 min.
    expect(byName(view.rows, "A")).toMatchObject({ matchesPlayed: 2, seconds: 3000 + 1230 + 910, goals: 1 });
    expect(byName(view.rows, "B")).toMatchObject({ matchesPlayed: 1, seconds: 2100, goals: 0 });
    expect(byName(view.rows, "C")).toMatchObject({ matchesPlayed: 1, seconds: 900, goals: 0 });
  });

  it("counts a match for a scorer with no minutes and ignores a voided goal (TS-5, S-TS-4)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a", "b", "c"]);
    const match = await newMatch(s);
    await append(s, match, twoPeriods({ starters: ["a"], bench: ["b", "c"] }, [
      { id: "g1", at: 31 * MIN, type: "goal-scored", scorer: "b" },
      { id: "g2", at: 32 * MIN, type: "goal-scored", scorer: "c" },
      { id: "v", at: 33 * MIN, type: "void", targetId: "g2" },
    ]));
    const view = await viewOf(s);
    expect(byName(view.rows, "B")).toMatchObject({ matchesPlayed: 1, seconds: 0, goals: 1 });
    expect(byName(view.rows, "C")).toMatchObject({ matchesPlayed: 0, seconds: 0, goals: 0 });
  });

  it("leaves rival own goals and rival goals out of every row (S-TS-5, S-TS-6)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a"]);
    const match = await newMatch(s);
    await append(s, match, twoPeriods({ starters: ["a"], bench: [] }, [
      { id: "o", at: 31 * MIN, type: "goal-scored", opponentOwnGoal: true },
      { id: "r", at: 32 * MIN, type: "opponent-goal-scored" },
    ]));
    const view = await viewOf(s);
    expect(byName(view.rows, "A")).toMatchObject({ matchesPlayed: 1, goals: 0 });
    expect(view.rows).toHaveLength(1);
  });

  it("ignores a goal whose scorer is neither squad nor guest (S-TS-18)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a"]);
    const match = await newMatch(s);
    await append(s, match, twoPeriods({ starters: ["a"], bench: [] }, [{ id: "g", at: 31 * MIN, type: "goal-scored", scorer: "stranger" }]));
    const view = await viewOf(s);
    expect(view.rows.map((row) => [row.name, row.goals])).toEqual([["A", 0]]);
  });

  it("shows an archived player only when they took part in a counted match (S-TS-8)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a", "q", "r"]);
    const match = await newMatch(s);
    await append(s, match, twoPeriods({ starters: ["a", "q"], bench: ["r"] }));
    await s.squad.archivePlayer(s.teamId, "q");
    await s.squad.archivePlayer(s.teamId, "r");
    const view = await viewOf(s);
    expect(view.rows.map((row) => [row.name, row.kind])).toEqual([
      ["A", "player"],
      ["Q", "archived"],
    ]);
    expect(byName(view.rows, "Q")).toMatchObject({ matchesPlayed: 1, seconds: 3000 });
  });

  it("groups guests by exact name across matches and lists only guests who took part (TS-2)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a"]);
    const one = await newMatch(s);
    await s.guests.add(s.teamId, { id: "g1", name: "Leo", matchId: one.id });
    await s.guests.add(s.teamId, { id: "g2", name: "Leo ", matchId: one.id });
    await s.guests.add(s.teamId, { id: "g3", name: "Idle", matchId: one.id });
    await append(s, one, twoPeriods({ starters: ["a", "g1"], bench: ["g2", "g3"] }, [
      { id: "g", at: 31 * MIN, type: "goal-scored", scorer: "g1" },
      { id: "sub", at: 40 * MIN, type: "substitution", outPlayerId: "g1", inPlayerId: "g2" },
    ]));
    const two = await newMatch(s, "Otro");
    await s.guests.add(s.teamId, { id: "g4", name: "Leo", matchId: two.id });
    await append(s, two, twoPeriods({ starters: ["a", "g4"], bench: [] }, [{ id: "g", at: 31 * MIN, type: "goal-scored", scorer: "g4" }]));

    const view = await viewOf(s);

    expect(view.rows.filter((row) => row.kind === "guest").map((row) => row.name)).toEqual(["Leo", "Leo "]);
    expect(byName(view.rows, "Leo")).toMatchObject({ kind: "guest", matchesPlayed: 2, goals: 2, numbers: [] });
    expect(byName(view.rows, "Leo ")).toMatchObject({ kind: "guest", matchesPlayed: 1, goals: 0 });
  });

  it("keeps a guest apart from a squad player with the same name", async () => {
    const s = await liveSetup();
    await s.squad.savePlayer(s.teamId, { id: "p-leo", teamId: s.teamId, name: "Leo", shirtNumbers: {} });
    const match = await newMatch(s);
    await s.guests.add(s.teamId, { id: "g1", name: "Leo", matchId: match.id });
    await append(s, match, twoPeriods({ starters: ["p-leo", "g1"], bench: [] }));
    const view = await viewOf(s);
    expect(view.rows.map((row) => [row.name, row.kind, row.matchesPlayed])).toEqual([
      ["Leo", "player", 1],
      ["Leo", "guest", 1],
    ]);
  });

  it("excludes archived matches and matches that are not over, whatever they hold (S-TS-2, S-TS-3)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a", "b"]);
    const done = await newMatch(s, "Done");
    await append(s, done, twoPeriods({ starters: ["a"], bench: ["b"] }));

    const archived = await newMatch(s, "Archived");
    await append(s, archived, twoPeriods({ starters: ["b"], bench: [] }, [{ id: "g", at: 31 * MIN, type: "goal-scored", scorer: "b" }]));
    await archiveMatch(s.deps, COACH, { teamId: s.teamId, matchId: archived.id });

    const lastPeriodOpen = await newMatch(s, "Open");
    await s.guests.add(s.teamId, { id: "ghost", name: "Ghost", matchId: lastPeriodOpen.id });
    await append(s, lastPeriodOpen, [
      { id: "l", at: 0, type: "lineup-set", starters: ["b", "ghost"], bench: [] },
      { id: "s1", at: 0, type: "period-started" },
      { id: "g", at: 5 * MIN, type: "goal-scored", scorer: "b" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ]);

    const view = await viewOf(s);

    expect(view.countedMatches).toBe(1);
    expect(view.skippedMatches).toBe(0);
    expect(view.rows.map((row) => row.name)).toEqual(["A", "B"]);
    expect(byName(view.rows, "B")).toMatchObject({ matchesPlayed: 0, seconds: 0, goals: 0 });
    expect(byName(view.rows, "A")).toMatchObject({ matchesPlayed: 1, seconds: 3000 });
  });

  it("applies the same finished gate as the minutes report: the last period of the format must have ended", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a"]);
    const match = await newMatch(s);
    await append(s, match, [
      { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: [] },
      { id: "s1", at: 0, type: "period-started" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ]);
    expect((await viewOf(s)).countedMatches).toBe(0);
    await append(s, match, [
      { id: "s2", at: 30 * MIN, type: "period-started" },
      { id: "e2", at: 55 * MIN, type: "period-ended" },
    ]);
    const view = await viewOf(s);
    expect(view.countedMatches).toBe(1);
    expect(byName(view.rows, "A")).toMatchObject({ matchesPlayed: 1, seconds: 3000 });
  });

  it("skips a match whose log cannot be projected, counts it, and keeps the other totals (S-TS-14)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a"]);
    const good = await newMatch(s, "Good");
    await append(s, good, twoPeriods({ starters: ["a"], bench: [] }));
    const bad = await newMatch(s, "Bad");
    const corrupted: LiveMatchDeps = {
      ...s.deps,
      events: {
        ...s.events,
        list: async (matchId) =>
          matchId === bad.id
            ? ([{ id: "x", at: 1.5, type: "period-started", sequence: 1 }] satisfies RecordedEvent[])
            : s.events.list(matchId),
      },
    };
    const result = await getTeamSeasonStats(corrupted, COACH, { teamId: s.teamId });
    if (!result.ok) throw new Error("the page must stay ok");
    expect(result.value.countedMatches).toBe(1);
    expect(result.value.skippedMatches).toBe(1);
    expect(byName(result.value.rows, "A")).toMatchObject({ matchesPlayed: 1, seconds: 3000 });
  });

  it("skips a match whose stored log is malformed (the store says so), counts it, and keeps the page ok (TS-11)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a"]);
    const good = await newMatch(s, "Good");
    await append(s, good, twoPeriods({ starters: ["a"], bench: [] }));
    const bad = await newMatch(s, "Bad");
    const corrupted: LiveMatchDeps = {
      ...s.deps,
      events: {
        ...s.events,
        list: async (matchId) => {
          if (matchId === bad.id) throw new MalformedEventLogError();
          return s.events.list(matchId);
        },
      },
    };
    const result = await getTeamSeasonStats(corrupted, COACH, { teamId: s.teamId });
    if (!result.ok) throw new Error("the page must stay ok");
    expect(result.value.countedMatches).toBe(1);
    expect(result.value.skippedMatches).toBe(1);
    expect(byName(result.value.rows, "A")).toMatchObject({ matchesPlayed: 1, seconds: 3000 });
  });

  it("still reports unavailable on any other read error: an outage is not a skipped match", async () => {
    const s = await liveSetup();
    await newMatch(s, "Any");
    const down: LiveMatchDeps = {
      ...s.deps,
      events: {
        ...s.events,
        list: async () => {
          throw new Error("Could not load the events");
        },
      },
    };
    expect(await getTeamSeasonStats(down, COACH, { teamId: s.teamId })).toEqual({ ok: false, error: { kind: "unavailable" } });
  });

  it("joins the shirt numbers of the active kits as numbers and leaves the rest empty (S-TS-9)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a", "b"], { [s.kitId]: 7 });
    const view = await viewOf(s);
    expect(byName(view.rows, "A").numbers).toEqual([7]);
    expect(byName(view.rows, "B").numbers).toEqual([]);
  });

  it("orders the rows by the requested sort and echoes it (S-TS-12)", async () => {
    const s = await liveSetup();
    await addPlayers(s, ["a", "b", "c"]);
    const match = await newMatch(s);
    await append(s, match, twoPeriods({ starters: ["a", "b"], bench: ["c"] }, [
      { id: "g1", at: 31 * MIN, type: "goal-scored", scorer: "c" },
      { id: "g2", at: 32 * MIN, type: "goal-scored", scorer: "c" },
      { id: "g3", at: 33 * MIN, type: "goal-scored", scorer: "b" },
    ]));
    const sort = { column: "goals", direction: "desc" } as const;
    const view = await viewOf(s, { sort });
    expect(view.sort).toEqual(sort);
    expect(view.rows.map((row) => row.name)).toEqual(["C", "B", "A"]);
    expect((await viewOf(s, { sort: { column: "goals", direction: "asc" } })).rows.map((row) => row.name)).toEqual(["A", "B", "C"]);
  });

  it("answers like a missing team for a team the viewer cannot see, and refuses an anonymous viewer without touching a port", async () => {
    const s = await liveSetup();
    let reads = 0;
    const spied: LiveMatchDeps = {
      ...s.deps,
      matches: { ...s.deps.matches, list: async (...args) => { reads += 1; return s.deps.matches.list(...args); } },
    };
    expect(await getTeamSeasonStats(spied, COACH, { teamId: "10000000-0000-4000-8000-0000000000ff" })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(await getTeamSeasonStats(spied, COACH, { teamId: "not-a-uuid" })).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(await getTeamSeasonStats(spied, null, { teamId: s.teamId })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(reads).toBe(0);
  });

  it("turns a store failure into unavailable without leaking its text", async () => {
    const s = await liveSetup();
    const broken: LiveMatchDeps = {
      ...s.deps,
      matches: { ...s.deps.matches, list: async () => { throw new Error("secret detail"); } },
    };
    expect(await getTeamSeasonStats(broken, COACH, { teamId: s.teamId })).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});
