import { describe, expect, it } from "vitest";

import type { MatchEvent } from "@/domain/match";
import type { GuestPlayer } from "@/domain/player";
import { liveSetup } from "@/infrastructure/memory/match-fixture";

import { checkParticipants, validateScorer } from "./participants";

const MATCH_A = "11111111-1111-4111-8111-111111111111";
const MATCH_B = "22222222-2222-4222-8222-222222222222";

async function setup() {
  const s = await liveSetup();
  const player = async (teamId: string, id: string) =>
    s.squad.savePlayer(teamId, { id, teamId, name: id, shirtNumbers: {} });
  await player(s.teamId, "p1");
  await player(s.teamId, "p2");
  await player(s.teamId, "archived");
  await s.squad.archivePlayer(s.teamId, "archived");
  const other = await s.seedTeam("Rival club");
  await player(other.teamId, "foreign");
  const guest = (id: string, matchId: string): GuestPlayer => ({ id, name: id, matchId });
  await s.guests.add(s.teamId, guest("g-a", MATCH_A));
  await s.guests.add(s.teamId, guest("g-b", MATCH_B));
  return { s, deps: { guests: s.guests, squad: s.squad }, teamId: s.teamId };
}

const lineup = (starters: string[], bench: string[]): MatchEvent => ({ id: "l", at: 1, type: "lineup-set", starters, bench });
const sub = (outPlayerId: string, inPlayerId: string): MatchEvent => ({ id: "s", at: 1, type: "substitution", outPlayerId, inPlayerId });
const unknown = (field: "playerId" | "scorer") => ({
  ok: false,
  error: { kind: "invalid", issues: [{ field, code: "unknown-player" }] },
});

describe("checkParticipants", () => {
  it("accepts team players (active or archived) and guests of this match in a lineup", async () => {
    const { deps, teamId } = await setup();
    const event = lineup(["p1", "g-a"], ["p2", "archived"]);
    expect(await checkParticipants(deps, teamId, MATCH_A, event)).toEqual({ ok: true, value: event });
  });

  it("rejects a guest of another match (S3.3)", async () => {
    const { deps, teamId } = await setup();
    expect(await checkParticipants(deps, teamId, MATCH_A, lineup(["p1", "g-b"], []))).toEqual(unknown("playerId"));
  });

  it("rejects a player of another team and an unknown id (S3.4)", async () => {
    const { deps, teamId } = await setup();
    expect(await checkParticipants(deps, teamId, MATCH_A, lineup(["foreign"], []))).toEqual(unknown("playerId"));
    expect(await checkParticipants(deps, teamId, MATCH_A, lineup(["p1"], ["ghost"]))).toEqual(unknown("playerId"));
  });

  it("checks both players of a substitution", async () => {
    const { deps, teamId } = await setup();
    expect((await checkParticipants(deps, teamId, MATCH_A, sub("p1", "g-a"))).ok).toBe(true);
    expect(await checkParticipants(deps, teamId, MATCH_A, sub("p1", "ghost"))).toEqual(unknown("playerId"));
    expect(await checkParticipants(deps, teamId, MATCH_A, sub("ghost", "p1"))).toEqual(unknown("playerId"));
  });

  it("checks both players of a late substitution like a substitution (MC5)", async () => {
    const { deps, teamId } = await setup();
    const late = (outPlayerId: string, inPlayerId: string): MatchEvent => ({
      id: "ls",
      at: 1,
      type: "late-substitution",
      outPlayerId,
      inPlayerId,
      minute: { period: 1, minute: 3 },
    });
    expect((await checkParticipants(deps, teamId, MATCH_A, late("p1", "g-a"))).ok).toBe(true);
    expect(await checkParticipants(deps, teamId, MATCH_A, late("p1", "g-b"))).toEqual(unknown("playerId"));
    expect(await checkParticipants(deps, teamId, MATCH_A, late("foreign", "p1"))).toEqual(unknown("playerId"));
  });

  it("checks the scorer of a goal and skips opponent own goals and rival goals (MG3)", async () => {
    const { deps, teamId } = await setup();
    const goal = (extra: object): MatchEvent => ({ id: "g", at: 1, type: "goal-scored", ...extra });
    expect((await checkParticipants(deps, teamId, MATCH_A, goal({ scorer: "g-a" }))).ok).toBe(true);
    expect(await checkParticipants(deps, teamId, MATCH_A, goal({ scorer: "g-b" }))).toEqual(unknown("scorer"));
    expect(await checkParticipants(deps, teamId, MATCH_A, goal({ scorer: "foreign" }))).toEqual(unknown("scorer"));
    expect((await checkParticipants(deps, teamId, MATCH_A, goal({ opponentOwnGoal: true }))).ok).toBe(true);
    const rival: MatchEvent = { id: "o", at: 1, type: "opponent-goal-scored" };
    expect((await checkParticipants(deps, teamId, MATCH_A, rival)).ok).toBe(true);
  });

  it("does not look at events without players", async () => {
    const { deps, teamId } = await setup();
    const event: MatchEvent = { id: "e", at: 1, type: "period-started" };
    expect(await checkParticipants(deps, teamId, MATCH_A, event)).toEqual({ ok: true, value: event });
  });

  it("reports every unknown player once", async () => {
    const { deps, teamId } = await setup();
    const result = await checkParticipants(deps, teamId, MATCH_A, lineup(["ghost", "p1"], ["ghost", "phantom"]));
    expect(result).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "playerId", code: "unknown-player" }] },
    });
  });
});

describe("validateScorer (R3.1)", () => {
  it("accepts a player of the team (S3.1) and a guest of this match (S3.2)", async () => {
    const { deps, teamId } = await setup();
    expect(await validateScorer(deps, teamId, MATCH_A, "p1")).toEqual({ ok: true, value: "p1" });
    expect(await validateScorer(deps, teamId, MATCH_A, "g-a")).toEqual({ ok: true, value: "g-a" });
  });

  it("rejects a guest of another match, a foreign player, an unknown id and a non-string", async () => {
    const { deps, teamId } = await setup();
    expect(await validateScorer(deps, teamId, MATCH_A, "g-b")).toEqual(unknown("scorer"));
    expect(await validateScorer(deps, teamId, MATCH_A, "foreign")).toEqual(unknown("scorer"));
    expect(await validateScorer(deps, teamId, MATCH_A, "ghost")).toEqual(unknown("scorer"));
    expect(await validateScorer(deps, teamId, MATCH_A, 7)).toEqual(unknown("scorer"));
  });
});

describe("checkParticipants tactical events", () => {
  const swap = (firstPlayerId: string, secondPlayerId: string): MatchEvent => ({ id: "sw", at: 1, type: "positions-swapped", firstPlayerId, secondPlayerId });

  it("checks both players of a swap and a move, guests included", async () => {
    const { deps, teamId } = await setup();
    expect((await checkParticipants(deps, teamId, MATCH_A, swap("p1", "g-a"))).ok).toBe(true);
    expect(await checkParticipants(deps, teamId, MATCH_A, swap("p1", "ghost"))).toEqual(unknown("playerId"));
    expect(await checkParticipants(deps, teamId, MATCH_A, swap("g-b", "p1"))).toEqual(unknown("playerId"));
    const move = (playerId: string): MatchEvent => ({ id: "mv", at: 1, type: "player-moved", playerId, slotId: "def-1" });
    expect((await checkParticipants(deps, teamId, MATCH_A, move("g-a"))).ok).toBe(true);
    expect(await checkParticipants(deps, teamId, MATCH_A, move("foreign"))).toEqual(unknown("playerId"));
  });

  it("names every player of a formation change and rejects an unknown one", async () => {
    const { deps, teamId } = await setup();
    const change = (...ids: string[]): MatchEvent => ({
      id: "fc",
      at: 1,
      type: "formation-changed",
      formationId: "f7-2-3-1",
      slots: ids.map((playerId, index) => ({ slotId: `s${index}`, playerId })),
    });
    expect((await checkParticipants(deps, teamId, MATCH_A, change("p1", "g-a", "p2"))).ok).toBe(true);
    expect(await checkParticipants(deps, teamId, MATCH_A, change("p1", "ghost"))).toEqual(unknown("playerId"));
    expect(await checkParticipants(deps, teamId, MATCH_A, change("p1", "g-b"))).toEqual(unknown("playerId"));
  });
});
