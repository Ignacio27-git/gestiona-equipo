import { describe, expect, it } from "vitest";

import type { MatchEvent, RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";
import { createInMemoryFamilyCalendar } from "@/infrastructure/memory/family-calendar";
import { createFakeFamilyTokens } from "@/infrastructure/memory/family-tokens";

import { familyCalendar } from "./family-calendar";
import type { FamilyCalendarData, FamilyMatchData, FamilySquadMember } from "./ports";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
const NOW = Date.UTC(2026, 11, 21, 10, 0);
const MIN = 60_000;

const F7: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 3 } },
};

const recorded = (events: readonly MatchEvent[]): RecordedEvent[] => events.map((event, index) => ({ ...event, sequence: index + 1 }));

/** Both periods of the format played to the end, with the given events in the middle of the second one. */
function finished(...middle: MatchEvent[]): RecordedEvent[] {
  return recorded([
    { id: "s1", at: 0, type: "period-started" },
    { id: "e1", at: 25 * MIN, type: "period-ended" },
    { id: "s2", at: 30 * MIN, type: "period-started" },
    ...middle,
    { id: "e2", at: 55 * MIN, type: "period-ended" },
  ]);
}

/** The first period played and nothing after it: the match is not over. */
const unfinished = (...middle: MatchEvent[]): RecordedEvent[] =>
  recorded([{ id: "s1", at: 0, type: "period-started" }, ...middle, { id: "e1", at: 25 * MIN, type: "period-ended" }]);

const goal = (id: string, scorer: string, at = 31 * MIN): MatchEvent => ({ id, at, type: "goal-scored", scorer });
const rival = (id: string, at = 32 * MIN): MatchEvent => ({ id, at, type: "opponent-goal-scored" });

function match(
  id: string,
  date: string,
  opponent: string,
  parts: Partial<FamilyMatchData> & { kickoffAt?: number | null } = {},
): FamilyMatchData {
  return {
    id,
    date,
    kickoffAt: null,
    opponent,
    isHome: true,
    round: null,
    competition: null,
    format: F7,
    events: [],
    guests: [],
    ...parts,
  };
}

const member = (id: string, name: string, numbers: number[] = []): FamilySquadMember => ({ id, name, numbers });

function setup(matches: FamilyMatchData[], rest: Partial<FamilyCalendarData> = {}) {
  const tokens = createFakeFamilyTokens();
  const source = createInMemoryFamilyCalendar();
  source.register(tokens.hash(TOKEN), { teamName: "Benjamín", matches, players: [], archivedScorers: [], ...rest });
  return { tokens, source, deps: { source, tokens } };
}

async function viewOf(s: ReturnType<typeof setup>, now = NOW) {
  const view = await familyCalendar(s.deps, TOKEN, now);
  if (view === null) throw new Error("expected a view");
  return view;
}

describe("familyCalendar sections", () => {
  it("splits Próximos ascending and Jugados descending around the Madrid day of now (S-FC-2)", async () => {
    const s = setup([
      match("0", "2027-01-05", "Third"),
      match("1", "2026-12-10", "Past"),
      match("2", "2026-12-28", "Second"),
      match("3", "2026-12-05", "Older"),
    ]);

    const view = await familyCalendar(s.deps, TOKEN, NOW);

    expect(view?.teamName).toBe("Benjamín");
    expect(view?.upcoming.map((m) => m.opponent)).toEqual(["Second", "Third"]);
    expect(view?.played.map((m) => m.opponent)).toEqual(["Past", "Older"]);
  });

  it("keeps an unfinished match of today upcoming, and moves it to played the next Madrid day", async () => {
    const s = setup([match("0", "2026-12-21", "Today")]);

    expect((await familyCalendar(s.deps, TOKEN, NOW))?.upcoming).toHaveLength(1);
    expect((await familyCalendar(s.deps, TOKEN, Date.UTC(2026, 11, 21, 23, 30)))?.played).toHaveLength(1);
  });

  it("moves a match to Jugados as soon as it is finished, even dated today or later (S-FG-3)", async () => {
    const s = setup([
      match("0", "2026-12-21", "Done today", { events: finished(goal("g", "p1")) }),
      match("1", "2026-12-21", "Still going", { events: unfinished() }),
      match("2", "2026-12-28", "Done ahead", { events: finished() }),
      match("3", "2026-12-29", "Later"),
    ]);

    const view = await viewOf(s);

    expect(view.upcoming.map((m) => m.opponent)).toEqual(["Still going", "Later"]);
    expect(view.played.map((m) => m.opponent)).toEqual(["Done ahead", "Done today"]);
  });

  it("keeps Jugados most recent first once finished matches are moved in", async () => {
    const s = setup([
      match("0", "2026-12-10", "Past pending"),
      match("1", "2026-12-21", "Today done", { events: finished() }),
      match("2", "2026-12-05", "Past done", { events: finished() }),
      match("3", "2026-12-24", "Ahead done", { events: finished() }),
    ]);

    expect((await viewOf(s)).played.map((m) => m.opponent)).toEqual(["Ahead done", "Today done", "Past pending", "Past done"]);
  });

  it("puts a timed match before a to-be-confirmed one on the same day and keeps null kickoffs (S-FC-3)", async () => {
    const s = setup([match("0", "2026-12-28", "Tbc"), match("1", "2026-12-28", "Timed", { kickoffAt: Date.UTC(2026, 11, 28, 9) })]);

    const view = await viewOf(s);

    expect(view.upcoming.map((m) => [m.opponent, m.kickoffAt])).toEqual([
      ["Timed", Date.UTC(2026, 11, 28, 9)],
      ["Tbc", null],
    ]);
  });
});

describe("familyCalendar results", () => {
  it("gives a finished match its score, home team first, oriented by is_home (S-FG-1)", async () => {
    const events = finished(goal("g1", "p1"), goal("g2", "p1"), goal("g3", "p2"), rival("r1"));
    const s = setup([
      match("0", "2026-12-10", "At home", { isHome: true, events }),
      match("1", "2026-12-09", "Away", { isHome: false, events }),
    ]);

    const view = await viewOf(s);

    expect(view.played.map((m) => [m.opponent, m.result])).toEqual([
      ["At home", { kind: "score", home: 3, away: 1 }],
      ["Away", { kind: "score", home: 1, away: 3 }],
    ]);
  });

  it("shows a past match that never finished as pending, and leaves upcoming matches without a result (S-FG-2)", async () => {
    const s = setup([
      match("0", "2026-12-10", "Never ended", { events: unfinished(goal("g", "p1", 5 * MIN)) }),
      match("1", "2026-12-10", "No events"),
      match("2", "2026-12-28", "Next"),
    ]);

    const view = await viewOf(s);

    expect(view.played.map((m) => [m.opponent, m.result])).toEqual([
      ["Never ended", { kind: "pending" }],
      ["No events", { kind: "pending" }],
    ]);
    expect(view.upcoming.map((m) => m.result)).toEqual([null]);
  });

  it("ignores a voided goal, even a void of a void restoring it (S-FG-5)", async () => {
    const s = setup([
      match("0", "2026-12-10", "Voided", {
        events: finished(goal("g1", "p1"), goal("g2", "p1"), { id: "v1", at: 33 * MIN, type: "void", targetId: "g1" }),
      }),
      match("1", "2026-12-09", "Restored", {
        events: finished(goal("g1", "p1"), { id: "v1", at: 33 * MIN, type: "void", targetId: "g1" }, { id: "v2", at: 34 * MIN, type: "void", targetId: "v1" }),
      }),
    ]);

    expect((await viewOf(s)).played.map((m) => m.result)).toEqual([
      { kind: "score", home: 1, away: 0 },
      { kind: "score", home: 1, away: 0 },
    ]);
  });

  it("counts a rival own goal in the score only, with no goals-list change (S-FG-6)", async () => {
    const s = setup(
      [match("0", "2026-12-10", "Own goal", { events: finished({ id: "o", at: 31 * MIN, type: "goal-scored", opponentOwnGoal: true }) })],
      { players: [member("p1", "Ana")] },
    );

    const view = await viewOf(s);

    expect(view.played[0]?.result).toEqual({ kind: "score", home: 1, away: 0 });
    expect(view.goals).toEqual([{ name: "Ana", numbers: [], goals: 0, guest: false }]);
  });

  it("skips a match whose log cannot be folded, shows it as pending and keeps the others (S-FG-18)", async () => {
    const broken = [{ id: "x", at: 1.5, type: "period-started", sequence: 1 }] satisfies RecordedEvent[];
    const s = setup(
      [
        match("0", "2026-12-10", "Broken", { events: broken }),
        match("1", "2026-12-09", "Fine", { events: finished(goal("g", "p1")) }),
        match("2", "2026-12-28", "Broken ahead", { events: broken }),
      ],
      { players: [member("p1", "Ana")] },
    );

    const view = await viewOf(s);

    expect(view.played.map((m) => [m.opponent, m.result])).toEqual([
      ["Broken", { kind: "pending" }],
      ["Fine", { kind: "score", home: 1, away: 0 }],
    ]);
    expect(view.upcoming.map((m) => [m.opponent, m.result])).toEqual([["Broken ahead", null]]);
    expect(view.goals).toEqual([{ name: "Ana", numbers: [], goals: 1, guest: false }]);
  });

  it("shows a match the source could not read as pending and leaves its goals out (FG-11)", async () => {
    const s = setup(
      [
        match("0", "2026-12-10", "Unreadable", { format: null, events: null }),
        match("1", "2026-12-09", "Fine", { events: finished(goal("g", "p1")) }),
        match("2", "2026-12-28", "Unreadable ahead", { format: null, events: null }),
      ],
      { players: [member("p1", "Ana")] },
    );

    const view = await viewOf(s);

    expect(view.played.map((m) => [m.opponent, m.result])).toEqual([
      ["Unreadable", { kind: "pending" }],
      ["Fine", { kind: "score", home: 1, away: 0 }],
    ]);
    expect(view.upcoming.map((m) => [m.opponent, m.result])).toEqual([["Unreadable ahead", null]]);
    expect(view.goals).toEqual([{ name: "Ana", numbers: [], goals: 1, guest: false }]);
  });

  it("folds a log with no lineup, bench or substitution at all (S-FG-17) and with them present alike", async () => {
    const bare = finished(goal("g1", "p1"), rival("r1"));
    const noisy = recorded([
      { id: "l", at: 0, type: "lineup-set", starters: ["p1"], bench: ["p2"] },
      { id: "s1", at: 0, type: "period-started" },
      { id: "sub", at: 10 * MIN, type: "substitution", outPlayerId: "p1", inPlayerId: "p2" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
      { id: "s2", at: 30 * MIN, type: "period-started" },
      goal("g1", "p1"),
      rival("r1"),
      { id: "e2", at: 55 * MIN, type: "period-ended" },
    ]);
    const s = setup([match("0", "2026-12-10", "Bare", { events: bare }), match("1", "2026-12-09", "Noisy", { events: noisy })]);

    expect((await viewOf(s)).played.map((m) => m.result)).toEqual([
      { kind: "score", home: 1, away: 1 },
      { kind: "score", home: 1, away: 1 },
    ]);
  });
});

describe("familyCalendar goals list", () => {
  const players = [member("p1", "Ana", [7, 10]), member("p2", "Beto"), member("p3", "Cris")];
  const archivedScorers = [member("q1", "Quique", [5]), member("q2", "Aitor")];

  function season() {
    return setup(
      [
        match("a", "2026-12-10", "Match A", {
          events: finished(goal("g1", "p1"), goal("g2", "p1", 32 * MIN), goal("g3", "q1", 33 * MIN), goal("g4", "guest-1", 34 * MIN), rival("r1")),
          guests: [{ id: "guest-1", name: "Leo" }, { id: "guest-3", name: "Idle" }],
        }),
        match("b", "2026-12-17", "Match B", {
          events: finished(goal("g1", "p2"), { id: "o", at: 32 * MIN, type: "goal-scored", opponentOwnGoal: true }),
          guests: [{ id: "guest-2", name: "Leo" }],
        }),
        match("c", "2026-12-28", "Match C", {
          events: unfinished(goal("g1", "p2", 5 * MIN), goal("g2", "q2", 6 * MIN)),
          guests: [{ id: "guest-4", name: "Ghost" }],
        }),
      ],
      { players, archivedScorers },
    );
  }

  it("lists the whole squad in manual order, then archived scorers, then guests alphabetically (S-FG-7..10)", async () => {
    const view = await viewOf(season());

    expect(view.goals).toEqual([
      { name: "Ana", numbers: [7, 10], goals: 2, guest: false },
      { name: "Beto", numbers: [], goals: 1, guest: false },
      { name: "Cris", numbers: [], goals: 0, guest: false },
      { name: "Quique", numbers: [5], goals: 1, guest: false },
      { name: "Idle", numbers: [], goals: 0, guest: true },
      { name: "Leo", numbers: [], goals: 1, guest: true },
    ]);
  });

  it("leaves out an archived scorer whose goals are only in an unfinished match, and a guest registered only there (S-FG-16)", async () => {
    const names = (await viewOf(season())).goals.map((row) => row.name);

    expect(names).not.toContain("Aitor");
    expect(names).not.toContain("Ghost");
  });

  it("does not count the goals of an unfinished match for anybody (S-FG-16)", async () => {
    const view = await viewOf(season());

    // Beto scored once in Match B and once in the unfinished Match C: only the first counts.
    expect(view.goals.find((row) => row.name === "Beto")?.goals).toBe(1);
  });

  it("keeps a guest apart from a squad player with the same name", async () => {
    const s = setup(
      [match("a", "2026-12-10", "A", { events: finished(goal("g", "guest-1")), guests: [{ id: "guest-1", name: "Ana" }] })],
      { players: [member("p1", "Ana")] },
    );

    expect((await viewOf(s)).goals).toEqual([
      { name: "Ana", numbers: [], goals: 0, guest: false },
      { name: "Ana", numbers: [], goals: 1, guest: true },
    ]);
  });

  it("counts a scorer that is neither squad nor guest in the score only (S-FG-19)", async () => {
    const s = setup([match("a", "2026-12-10", "A", { events: finished(goal("g", "stranger")) })], { players: [member("p1", "Ana")] });

    const view = await viewOf(s);

    expect(view.played[0]?.result).toEqual({ kind: "score", home: 1, away: 0 });
    expect(view.goals).toEqual([{ name: "Ana", numbers: [], goals: 0, guest: false }]);
  });

  it("lists the squad with zeros before any match is finished", async () => {
    const s = setup([match("a", "2026-12-28", "Ahead")], { players });

    expect((await viewOf(s)).goals.map((row) => [row.name, row.goals])).toEqual([["Ana", 0], ["Beto", 0], ["Cris", 0]]);
  });
});

describe("familyCalendar privacy and hardening", () => {
  it("carries no minutes, matches played or lineup data in the view (FG-10)", async () => {
    const s = setup(
      [match("a", "2026-12-10", "A", { events: finished(goal("g", "p1")), guests: [{ id: "guest-1", name: "Leo" }] })],
      { players: [member("p1", "Ana", [7])] },
    );

    const view = await viewOf(s);

    expect(Object.keys(view).sort()).toEqual(["goals", "played", "teamName", "upcoming"]);
    expect(Object.keys(view.played[0] ?? {}).sort()).toEqual(
      ["competition", "date", "id", "isHome", "kickoffAt", "opponent", "result", "round"],
    );
    expect(Object.keys(view.goals[0] ?? {}).sort()).toEqual(["goals", "guest", "name", "numbers"]);
    expect(JSON.stringify(view)).not.toMatch(/seconds|minutes|matchesPlayed|events|guests|format/i);
  });

  it("looks the link up by the hash, never by the plaintext token (FC-2)", async () => {
    const s = setup([]);

    await familyCalendar(s.deps, TOKEN, NOW);

    expect(s.source.reads()).toEqual([s.tokens.hash(TOKEN)]);
    expect(s.source.reads()).not.toContain(TOKEN);
  });

  it("answers an empty calendar, not null, for a team with a link and no matches (S-FC-13)", async () => {
    const s = setup([]);

    expect(await familyCalendar(s.deps, TOKEN, NOW)).toEqual({ teamName: "Benjamín", upcoming: [], played: [], goals: [] });
  });

  it("answers null for a well-formed but unknown token (S-FC-8)", async () => {
    const s = setup([]);
    const unknown = "Z".repeat(43);

    expect(await familyCalendar(s.deps, unknown, NOW)).toBeNull();
    expect(s.source.reads()).toEqual([s.tokens.hash(unknown)]);
  });

  it.each(["abc", `${"a".repeat(42)}+`, "a".repeat(44), "", undefined, null, 42])(
    "answers null for the malformed token %j without reaching the source (S-FC-7)",
    async (malformed) => {
      const s = setup([]);

      expect(await familyCalendar(s.deps, malformed, NOW)).toBeNull();
      expect(s.source.reads()).toEqual([]);
    },
  );

  it("lets a source failure propagate instead of disguising an outage as a 404", async () => {
    const s = setup([]);
    s.source.failWith(new Error("down"));

    await expect(familyCalendar(s.deps, TOKEN, NOW)).rejects.toThrow("down");
  });
});
