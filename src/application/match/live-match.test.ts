import { describe, expect, it } from "vitest";

import type { Match } from "@/domain/match";
import { COACH, liveSetup } from "@/infrastructure/memory/match-fixture";

import type { MatchEventStore } from "./event-store";
import { loadLiveMatch, recordLiveEvent, recordLiveEventDetailed } from "./live-match";
import { RecordingClaimLostError } from "./recording-claim";
import { saveMatch } from "./save-match";

type Setup = Awaited<ReturnType<typeof liveSetup>>;

async function newMatch(s: Setup, opponent = "Betis"): Promise<Match> {
  const result = await saveMatch(s.deps, COACH, { teamId: s.teamId, opponent, isHome: true, date: "2026-12-20" });
  if (!result.ok) throw new Error(`fixture failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

async function withPlayers(...ids: string[]) {
  const s = await liveSetup();
  for (const id of ids) await s.squad.savePlayer(s.teamId, { id, teamId: s.teamId, name: id, shirtNumbers: {} });
  return { s, match: await newMatch(s) };
}

const record = (s: Setup, match: Match, event: unknown) =>
  recordLiveEvent(s.deps, COACH, { teamId: s.teamId, matchId: match.id, event });

const lineup = { id: "l1", at: 1_000, type: "lineup-set", starters: ["a"], bench: ["b"] };
const start = { id: "s1", at: 2_000, type: "period-started" };

describe("recordLiveEvent", () => {
  it("stores the event and returns the fresh log (S1.1)", async () => {
    const { s, match } = await withPlayers("a", "b");

    const first = await record(s, match, lineup);
    const second = await record(s, match, start);

    expect(first).toEqual({ ok: true, value: { log: [{ ...lineup, sequence: 1 }] } });
    expect(second).toEqual({ ok: true, value: { log: [{ ...lineup, sequence: 1 }, { ...start, sequence: 2 }] } });
    expect(await s.events.list(match.id)).toHaveLength(2);
  });

  it("treats a retry of the same event as success without a second row (S4.18)", async () => {
    const { s, match } = await withPlayers("a", "b");
    await record(s, match, lineup);
    await record(s, match, start);

    const retry = await record(s, match, start);

    expect(retry).toMatchObject({ ok: true, value: { log: [{ id: "l1" }, { id: "s1" }] } });
    expect(await s.events.list(match.id)).toHaveLength(2);
  });

  it("answers a retry of a lineup after kickoff as success, not match-started", async () => {
    const { s, match } = await withPlayers("a", "b");
    await record(s, match, lineup);
    await record(s, match, start);

    expect((await record(s, match, lineup)).ok).toBe(true);
  });

  it("answers a retry of an Undo as success, not undo-not-allowed", async () => {
    const { s, match } = await withPlayers("a", "b");
    for (const event of [lineup, start, { id: "pe", at: 3_000, type: "period-ended" }]) await record(s, match, event);
    const undo = { id: "v1", at: 4_000, type: "void", targetId: "pe" };

    expect((await record(s, match, undo)).ok).toBe(true);
    expect((await record(s, match, undo)).ok).toBe(true);
    expect(await s.events.list(match.id)).toHaveLength(4);
  });

  it("reports a malformed event as invalid and stores nothing", async () => {
    const { s, match } = await withPlayers("a");

    expect(await record(s, match, { id: "", at: "now", type: "period-started" })).toEqual({
      ok: false,
      error: {
        kind: "invalid",
        issues: [
          { field: "eventId", code: "required" },
          { field: "at", code: "not-integer" },
        ],
      },
    });
    expect(await record(s, match, "nonsense")).toMatchObject({ ok: false, error: { kind: "invalid" } });
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("refuses an event type the console never records", async () => {
    const { s, match } = await withPlayers("a");

    for (const event of [
      { id: "b", at: 1, type: "bench-player-added", playerId: "a" },
      { id: "b2", at: 1, type: "bench-player-removed", playerId: "a" },
    ]) {
      expect(await record(s, match, event)).toEqual({ ok: false, error: { kind: "event-not-allowed" } });
    }
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("refuses a lineup after kickoff with match-started (S4.20)", async () => {
    const { s, match } = await withPlayers("a", "b");
    await record(s, match, lineup);
    await record(s, match, start);

    expect(await record(s, match, { ...lineup, id: "l2", at: 5_000 })).toEqual({ ok: false, error: { kind: "match-started" } });
  });

  it("refuses an Undo once the next period has started (S4.6)", async () => {
    const { s, match } = await withPlayers("a", "b");
    for (const event of [lineup, start, { id: "pe", at: 3_000, type: "period-ended" }, { id: "s2", at: 4_000, type: "period-started" }]) {
      await record(s, match, event);
    }

    expect(await record(s, match, { id: "v", at: 5_000, type: "void", targetId: "pe" })).toEqual({
      ok: false,
      error: { kind: "undo-not-allowed" },
    });
    expect(await s.events.list(match.id)).toHaveLength(4);
  });

  it("refuses players that are not the team's or this match's guests", async () => {
    const { s, match } = await withPlayers("a");

    expect(await record(s, match, { ...lineup, bench: ["ghost"] })).toMatchObject({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "playerId", code: "unknown-player" }] },
    });
  });

  it("accepts guests of this match in a lineup and a substitution", async () => {
    const { s, match } = await withPlayers("a");
    await s.guests.add(s.teamId, { id: "g1", name: "Pablo", matchId: match.id });

    expect((await record(s, match, { ...lineup, bench: ["g1"] })).ok).toBe(true);
    expect((await record(s, match, start)).ok).toBe(true);
    expect((await record(s, match, { id: "sub", at: 3_000, type: "substitution", outPlayerId: "a", inPlayerId: "g1" })).ok).toBe(true);
  });

  describe("goals, late substitutions and corrections (step 1.9)", () => {
    /** Plays every period of the frozen format, so the match has ended implicitly (not archived). */
    async function endedMatch(s: Setup, match: Match) {
      await record(s, match, lineup);
      for (let period = 1; period <= match.format.periods; period += 1) {
        const base = period * 100_000;
        await record(s, match, { id: `s${period}`, at: base, type: "period-started" });
        await record(s, match, { id: `e${period}`, at: base + 50_000, type: "period-ended" });
      }
    }
    const refused = (kind: string) => ({ ok: false, error: { kind } });

    it("stores goals, rival goals and late substitutions, live and after the end (LM2.1, LM3.1)", async () => {
      const { s, match } = await withPlayers("a", "b");
      await record(s, match, lineup);
      await record(s, match, start);
      expect((await record(s, match, { id: "g1", at: 3_000, type: "goal-scored", scorer: "a" })).ok).toBe(true);
      await record(s, match, { id: "e1", at: 50_000, type: "period-ended" });
      for (let period = 2; period <= match.format.periods; period += 1) {
        await record(s, match, { id: `s${period}`, at: period * 100_000, type: "period-started" });
        await record(s, match, { id: `e${period}`, at: period * 100_000 + 50_000, type: "period-ended" });
      }

      const late = [
        { id: "g2", at: 900_000_000, type: "goal-scored", scorer: "b", minute: { period: 1, minute: 3 } },
        { id: "g3", at: 900_000_001, type: "goal-scored", opponentOwnGoal: true },
        { id: "o1", at: 900_000_002, type: "opponent-goal-scored" },
        { id: "ls", at: 900_000_003, type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 5 } },
      ];
      for (const event of late) expect((await record(s, match, event)).ok).toBe(true);
      expect((await s.events.list(match.id)).map((e) => e.id)).toEqual(expect.arrayContaining(["g1", "g2", "g3", "o1", "ls"]));
    });

    it("refuses a goal whose scorer is a foreign guest, a player of another team or unknown (MG3.1)", async () => {
      const { s, match } = await withPlayers("a");
      const other = await newMatch(s, "Sevilla");
      await s.guests.add(s.teamId, { id: "g-other", name: "Lola", matchId: other.id });
      for (const scorer of ["g-other", "ghost"]) {
        expect(await record(s, match, { id: `g-${scorer}`, at: 1, type: "goal-scored", scorer })).toMatchObject({
          ok: false,
          error: { kind: "invalid", issues: [{ field: "scorer", code: "unknown-player" }] },
        });
      }
      expect(await s.events.list(match.id)).toEqual([]);
    });

    it("refuses a goal with neither scorer nor opponentOwnGoal, and accepts a guest scorer (MG3.2, MG3.3)", async () => {
      const { s, match } = await withPlayers("a", "b");
      await s.guests.add(s.teamId, { id: "g1", name: "Pablo", matchId: match.id });
      await record(s, match, lineup);
      await record(s, match, start);
      expect(await record(s, match, { id: "g0", at: 3_000, type: "goal-scored" })).toMatchObject({
        ok: false,
        error: { kind: "invalid", issues: [{ field: "scorer", code: "required" }] },
      });
      expect((await record(s, match, { id: "g1", at: 3_000, type: "goal-scored", scorer: "g1" })).ok).toBe(true);
      expect(await s.events.list(match.id)).toHaveLength(3);
    });

    it("refuses a late substitution naming a foreign player, and an invalid minute", async () => {
      const { s, match } = await withPlayers("a");
      const minute = { period: 1, minute: 2 };
      expect(await record(s, match, { id: "x", at: 1, type: "late-substitution", outPlayerId: "a", inPlayerId: "ghost", minute })).toMatchObject({
        ok: false,
        error: { kind: "invalid", issues: [{ field: "playerId", code: "unknown-player" }] },
      });
      expect(await record(s, match, { id: "y", at: 1, type: "late-substitution", outPlayerId: "a", inPlayerId: "a", minute: { period: 1, minute: 0 } })).toMatchObject({
        ok: false,
        error: { kind: "invalid" },
      });
      expect(await s.events.list(match.id)).toEqual([]);
    });

    it("voids and restores goals and substitutions after the end, refusing other targets (LM3, LM4.1, MC6)", async () => {
      const { s, match } = await withPlayers("a", "b");
      await endedMatch(s, match);
      await record(s, match, { id: "g", at: 800_000, type: "goal-scored", scorer: "a", minute: { period: 1, minute: 2 } });
      const lastEnd = `e${match.format.periods}`;

      expect((await record(s, match, { id: "v1", at: 900_000, type: "void", targetId: "g" })).ok).toBe(true);
      expect(await record(s, match, { id: "v2", at: 900_001, type: "void", targetId: "g" })).toEqual(refused("undo-not-allowed"));
      expect((await record(s, match, { id: "v3", at: 900_002, type: "void", targetId: "v1" })).ok).toBe(true);
      expect(await record(s, match, { id: "v4", at: 900_003, type: "void", targetId: "l1" })).toEqual(refused("undo-not-allowed"));
      expect(await record(s, match, { id: "v5", at: 900_004, type: "void", targetId: "unknown" })).toEqual(refused("undo-not-allowed"));
      if (match.format.periods > 1) {
        expect(await record(s, match, { id: "v6", at: 900_005, type: "void", targetId: "e1" })).toEqual(refused("undo-not-allowed"));
      }
      expect((await record(s, match, { id: "v7", at: 900_006, type: "void", targetId: lastEnd })).ok).toBe(true);
    });

    it("answers a retry of a stored late substitution and goal as success without a second row (R1.3, MC7.2)", async () => {
      const { s, match } = await withPlayers("a", "b");
      await endedMatch(s, match);
      const events = [
        { id: "ls", at: 900_000, type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 4 } },
        { id: "g", at: 900_001, type: "goal-scored", scorer: "a", minute: { period: 1, minute: 2 } },
      ];
      for (const event of events) {
        expect((await record(s, match, event)).ok).toBe(true);
        const before = (await s.events.list(match.id)).length;
        expect((await record(s, match, event)).ok).toBe(true);
        expect(await s.events.list(match.id)).toHaveLength(before);
      }
    });
  });

  it("never rejects a D-10 warning: it is stored and projected, not refused (S1.5, R1.6)", async () => {
    const { s, match } = await withPlayers("a", "b", "c");
    await record(s, match, lineup);
    await record(s, match, start);

    // out player not on the field, in player not called up, then a re-entry
    const outNotOnField = { id: "w1", at: 3_000, type: "substitution", outPlayerId: "b", inPlayerId: "c" };
    const reentry = { id: "w2", at: 4_000, type: "substitution", outPlayerId: "c", inPlayerId: "b" };

    expect((await record(s, match, outNotOnField)).ok).toBe(true);
    expect((await record(s, match, reentry)).ok).toBe(true);
    expect(await s.events.list(match.id)).toHaveLength(4);
  });

  it("checks the frozen match format: more starters than players on the field are invalid and nothing is stored", async () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const { s, match } = await withPlayers(...ids);

    const result = await record(s, match, { ...lineup, starters: ids, bench: [] });

    expect(result).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "starters", code: "out-of-range", max: 7, eventId: "l1" }] },
    });
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("stores a lineup with its formation pair when it fits the frozen format", async () => {
    const { s, match } = await withPlayers("a", "b");
    const withPair = { ...lineup, formationId: "f7-3-2-1", slots: [{ slotId: "gk", playerId: "a" }] };

    expect(await record(s, match, withPair)).toMatchObject({ ok: true });
    expect(await s.events.list(match.id)).toEqual([{ ...withPair, sequence: 1 }]);
    const clash = { ...lineup, id: "l2", at: 1_500, formationId: "f8-3-3-1", slots: [{ slotId: "gk", playerId: "a" }] };
    expect(await record(s, match, clash)).toMatchObject({ ok: false, error: { kind: "invalid" } });
  });

  it("answers not-found for an unknown, malformed or archived match", async () => {
    const { s, match } = await withPlayers("a");
    const archived = await newMatch(s, "Sevilla");
    await s.matches.archive(s.teamId, archived.id);

    for (const matchId of ["10000000-0000-4000-8000-0000000000ff", "nope", archived.id]) {
      expect(await recordLiveEvent(s.deps, COACH, { teamId: s.teamId, matchId, event: lineup })).toEqual({
        ok: false,
        error: { kind: "not-found" },
      });
    }
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("answers unauthenticated, and not-found for a team the viewer cannot see", async () => {
    const { s, match } = await withPlayers("a");
    expect(await recordLiveEvent(s.deps, null, { teamId: s.teamId, matchId: match.id, event: lineup })).toEqual({
      ok: false,
      error: { kind: "unauthenticated" },
    });
    const blind = await liveSetup({ visibleTeams: [] });
    expect(await recordLiveEvent(blind.deps, COACH, { teamId: s.teamId, matchId: match.id, event: lineup })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
  });

  it("answers unavailable, without backend text, when the store fails", async () => {
    const { s, match } = await withPlayers("a");
    const deps = {
      ...s.deps,
      events: {
        ...s.events,
        list: async () => {
          throw new Error("secret detail");
        },
      },
    };

    const result = await recordLiveEvent(deps, COACH, { teamId: s.teamId, matchId: match.id, event: lineup });

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
  });

  it("reports a clash of the same id with different content as invalid", async () => {
    const { s, match } = await withPlayers("a", "b");
    await record(s, match, lineup);

    expect(await record(s, match, { ...lineup, bench: [] })).toMatchObject({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "eventId", code: "duplicate" }] },
    });
  });
});

describe("loadLiveMatch", () => {
  it("returns the frozen format, the log, the squad and this match's guests only", async () => {
    const { s, match } = await withPlayers("a", "b");
    const other = await newMatch(s, "Sevilla");
    await s.guests.add(s.teamId, { id: "g1", name: "Pablo", matchId: match.id });
    await s.guests.add(s.teamId, { id: "g2", name: "Lola", matchId: other.id });
    await s.squad.archivePlayer(s.teamId, "b");
    await record(s, match, lineup);

    const loaded = await loadLiveMatch(s.deps, COACH, { teamId: s.teamId, matchId: match.id });

    expect(loaded).toMatchObject({
      ok: true,
      value: {
        team: { id: s.teamId },
        match: { id: match.id, format: match.format },
        log: [{ id: "l1", sequence: 1 }],
        players: [{ id: "a" }],
        archivedPlayers: [{ id: "b" }],
        guests: [{ id: "g1" }],
      },
    });
  });

  it("answers not-found for an archived or unknown match", async () => {
    const { s } = await withPlayers("a");
    const archived = await newMatch(s, "Sevilla");
    await s.matches.archive(s.teamId, archived.id);

    for (const matchId of [archived.id, "nope"]) {
      expect(await loadLiveMatch(s.deps, COACH, { teamId: s.teamId, matchId })).toEqual({ ok: false, error: { kind: "not-found" } });
    }
  });
});

describe("recordLiveEvent with a fenced store (MRC-5)", () => {
  /** The same setup with an event store that refuses every append like the server does after a takeover. */
  function refusing(s: Setup): Setup["deps"] {
    const events: MatchEventStore = {
      list: (matchId) => s.events.list(matchId),
      async append() {
        throw new RecordingClaimLostError();
      },
    };
    return { ...s.deps, events };
  }

  it("answers claim-lost when the store refuses the claim token, and stores nothing", async () => {
    const { s, match } = await withPlayers("a", "b");

    const result = await recordLiveEvent(refusing(s), COACH, { teamId: s.teamId, matchId: match.id, event: lineup });

    expect(result).toEqual({ ok: false, error: { kind: "claim-lost" } });
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("still answers a replay of a stored event with success: the replay lookup comes before the fence", async () => {
    const { s, match } = await withPlayers("a", "b");
    await record(s, match, lineup);

    const result = await recordLiveEvent(refusing(s), COACH, { teamId: s.teamId, matchId: match.id, event: lineup });

    expect(result).toEqual({ ok: true, value: { log: [{ ...lineup, sequence: 1 }] } });
  });

  it("keeps any other storage failure as unavailable", async () => {
    const { s, match } = await withPlayers("a", "b");
    const broken: MatchEventStore = {
      list: (matchId) => s.events.list(matchId),
      async append() {
        throw new Error("secret detail");
      },
    };

    const result = await recordLiveEvent({ ...s.deps, events: broken }, COACH, { teamId: s.teamId, matchId: match.id, event: lineup });

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});

describe("recordLiveEventDetailed", () => {
  it("tells a stored event from an already present one", async () => {
    const { s, match } = await withPlayers("a", "b");
    const input = { teamId: s.teamId, matchId: match.id, event: lineup };

    const first = await recordLiveEventDetailed(s.deps, COACH, input);
    const retry = await recordLiveEventDetailed(s.deps, COACH, input);

    expect(first).toMatchObject({ ok: true, value: { replayed: false, log: [{ id: "l1", sequence: 1 }] } });
    expect(retry).toMatchObject({ ok: true, value: { replayed: true, log: [{ id: "l1", sequence: 1 }] } });
  });
});
