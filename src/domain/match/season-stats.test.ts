import { describe, expect, it } from "vitest";
import type { MatchEvent } from "@/domain/match/events";
import type { GoalEntry } from "@/domain/match/goals";
import type { PlayerMinutes } from "@/domain/match/fold";
import { projectMatch } from "@/domain/match/project";
import { aggregateSeason, type CountedMatch } from "@/domain/match/season-stats";
import { recorded } from "@/domain/match/test-helpers";
import type { MatchFormat } from "@/domain/team";

const F7: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 3 } },
};
const MIN = 60_000;

function played(playerId: string, seconds: number): PlayerMinutes {
  return { playerId, seconds, periodSeconds: [seconds], stints: [] };
}

function ownGoal(eventId: string, scorer: string | null, opponentOwnGoal = false): GoalEntry {
  return { eventId, side: "own", scorer, opponentOwnGoal, period: 1, minute: 3, minuteSource: "derived" };
}

function opponentGoal(eventId: string): GoalEntry {
  return { eventId, side: "opponent", scorer: null, opponentOwnGoal: false, period: 1, minute: 9, minuteSource: "derived" };
}

function match(parts: Partial<CountedMatch>): CountedMatch {
  return { players: [], goals: [], guests: [], ...parts };
}

describe("aggregateSeason", () => {
  it("sums seconds and matches played over two matches (S-TS-1)", () => {
    const totals = aggregateSeason([
      match({ players: [played("p", 20 * 60 + 30)] }),
      match({ players: [played("p", 15 * 60 + 10), played("q", 600)] }),
    ]);
    expect(totals.byPlayer.get("p")).toEqual({ matchesPlayed: 2, seconds: 2140, goals: 0 });
    expect(totals.byPlayer.get("q")).toEqual({ matchesPlayed: 1, seconds: 600, goals: 0 });
  });

  it("counts a match played only with minutes above zero or a counted goal (TS-5)", () => {
    const totals = aggregateSeason([
      match({ players: [played("idle", 0), played("scorer", 0)], goals: [ownGoal("g1", "scorer")] }),
      match({ players: [played("idle", 0), played("scorer", 300)], goals: [ownGoal("g2", "scorer"), ownGoal("g3", "scorer")] }),
    ]);
    expect(totals.byPlayer.get("idle")).toEqual({ matchesPlayed: 0, seconds: 0, goals: 0 });
    expect(totals.byPlayer.get("scorer")).toEqual({ matchesPlayed: 2, seconds: 300, goals: 3 });
  });

  it("counts a goal for a scorer who has no minutes entry at all", () => {
    const totals = aggregateSeason([match({ goals: [ownGoal("g1", "ghost-minutes")] })]);
    expect(totals.byPlayer.get("ghost-minutes")).toEqual({ matchesPlayed: 1, seconds: 0, goals: 1 });
  });

  it("ignores a voided goal, taking the counted goals from the real projection", () => {
    const events: MatchEvent[] = [
      { id: "l", at: 0, type: "lineup-set", starters: ["a", "b", "c", "d", "e", "f", "g"], bench: ["h"] },
      { id: "s1", at: 0, type: "period-started" },
      { id: "g1", at: 5 * MIN, type: "goal-scored", scorer: "a" },
      { id: "g2", at: 6 * MIN, type: "goal-scored", scorer: "b" },
      { id: "v1", at: 7 * MIN, type: "void", targetId: "g1" },
      { id: "e1", at: 25 * MIN, type: "period-ended" },
    ];
    const result = projectMatch(recorded(events), F7, 80 * MIN);
    if (!result.ok) throw new Error("log should project");
    const totals = aggregateSeason([{ players: result.value.players, goals: result.value.goals, guests: [] }]);
    expect(totals.byPlayer.get("a")).toEqual({ matchesPlayed: 1, seconds: 25 * 60, goals: 0 });
    expect(totals.byPlayer.get("b")).toEqual({ matchesPlayed: 1, seconds: 25 * 60, goals: 1 });
    expect(totals.byPlayer.get("h")).toEqual({ matchesPlayed: 0, seconds: 0, goals: 0 });
  });

  it("leaves everyone unchanged for an opponent goal and for a rival own goal with no scorer", () => {
    const totals = aggregateSeason([
      match({
        players: [played("p", 600)],
        goals: [opponentGoal("o1"), ownGoal("o2", null, true), ownGoal("g1", "p")],
      }),
    ]);
    expect(totals.byPlayer.get("p")).toEqual({ matchesPlayed: 1, seconds: 600, goals: 1 });
    expect([...totals.byPlayer.keys()]).toEqual(["p"]);
    expect(totals.byGuestName.size).toBe(0);
  });

  it("groups guests across matches by their exact name (S-TS-7)", () => {
    const totals = aggregateSeason([
      match({ guests: [{ id: "g-a", name: "Leo" }], players: [played("g-a", 600)], goals: [ownGoal("x1", "g-a")] }),
      match({
        guests: [{ id: "g-b", name: "Leo" }],
        players: [played("g-b", 900)],
        goals: [ownGoal("x2", "g-b"), ownGoal("x3", "g-b")],
      }),
    ]);
    expect(totals.byGuestName.get("Leo")).toEqual({ matchesPlayed: 2, seconds: 1500, goals: 3 });
    expect(totals.byGuestName.size).toBe(1);
    expect(totals.byPlayer.size).toBe(0);
  });

  it("keeps names that differ by a trailing space, and a guest apart from a squad player of the same name", () => {
    const totals = aggregateSeason([
      match({
        guests: [{ id: "g-a", name: "Leo" }, { id: "g-b", name: "Leo " }],
        players: [played("g-a", 60), played("g-b", 120), played("squad-leo", 300)],
      }),
    ]);
    expect(totals.byGuestName.get("Leo")).toEqual({ matchesPlayed: 1, seconds: 60, goals: 0 });
    expect(totals.byGuestName.get("Leo ")).toEqual({ matchesPlayed: 1, seconds: 120, goals: 0 });
    expect(totals.byPlayer.get("squad-leo")).toEqual({ matchesPlayed: 1, seconds: 300, goals: 0 });
  });

  it("gives every registered guest an entry, even with no minutes and no goals", () => {
    const totals = aggregateSeason([
      match({ guests: [{ id: "g-a", name: "Mia" }, { id: "g-b", name: "Noa" }], players: [played("g-b", 480)] }),
    ]);
    expect(totals.byGuestName.get("Mia")).toEqual({ matchesPlayed: 0, seconds: 0, goals: 0 });
    expect(totals.byGuestName.get("Noa")).toEqual({ matchesPlayed: 1, seconds: 480, goals: 0 });
  });

  it("counts a match once for two guests that share a name in the same match", () => {
    const totals = aggregateSeason([
      match({
        guests: [{ id: "g-a", name: "Leo" }, { id: "g-b", name: "Leo" }],
        players: [played("g-a", 100), played("g-b", 200)],
      }),
    ]);
    expect(totals.byGuestName.get("Leo")).toEqual({ matchesPlayed: 1, seconds: 300, goals: 0 });
  });

  it("keeps a scorer id that is neither squad nor guest apart from guests (S-TS-18)", () => {
    const totals = aggregateSeason([
      match({ guests: [{ id: "g-a", name: "Leo" }], players: [played("g-a", 60)], goals: [ownGoal("x1", "unknown-id")] }),
    ]);
    expect(totals.byGuestName.get("Leo")).toEqual({ matchesPlayed: 1, seconds: 60, goals: 0 });
    expect([...totals.byGuestName.keys()]).toEqual(["Leo"]);
  });

  it("returns empty totals for no matches and only finite numbers otherwise", () => {
    const empty = aggregateSeason([]);
    expect(empty.byPlayer.size).toBe(0);
    expect(empty.byGuestName.size).toBe(0);

    const totals = aggregateSeason([match({ players: [played("p", 0)], guests: [{ id: "g", name: "Leo" }] })]);
    const tallies = [...totals.byPlayer.values(), ...totals.byGuestName.values()];
    expect(tallies).toHaveLength(2);
    for (const tally of tallies) {
      expect(Number.isFinite(tally.matchesPlayed + tally.seconds + tally.goals)).toBe(true);
    }
  });
});
