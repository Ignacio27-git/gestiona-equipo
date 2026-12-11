// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseMatchEvent } from "@/application/match/parse-event";
import { projectMatch, type MatchEvent } from "@/domain/match";
import { FORMAT_PRESETS } from "@/domain/team";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";

import { cleanup, createCoach, createMatch, type Coach } from "./support";

let coach: Promise<Coach>;

beforeAll(() => {
  coach = createCoach("corrections");
});

afterAll(cleanup);

const MINUTE = 60_000;
const KICKOFF = 1_000_000;

// 20 minutes of the first period with A on the field and B on the bench; every correction is appended afterwards.
const LOG: readonly MatchEvent[] = [
  { id: "l1", at: KICKOFF - MINUTE, type: "lineup-set", starters: ["a"], bench: ["b"] },
  { id: "s1", at: KICKOFF, type: "period-started" },
  { id: "e1", at: KICKOFF + 20 * MINUTE, type: "period-ended" },
  // Late corrections, stored after the period ended (MC2.3, LM3).
  { id: "late1", at: KICKOFF + 30 * MINUTE, type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 11 } },
  { id: "g1", at: KICKOFF + 31 * MINUTE, type: "goal-scored", scorer: "b", minute: { period: 1, minute: 15 } },
  { id: "g2", at: KICKOFF + 32 * MINUTE, type: "goal-scored", opponentOwnGoal: true, minute: { period: 1, minute: 3 } },
  { id: "g3", at: KICKOFF + 33 * MINUTE, type: "opponent-goal-scored" },
  { id: "v1", at: KICKOFF + 34 * MINUTE, type: "void", targetId: "g3" },
  { id: "v2", at: KICKOFF + 35 * MINUTE, type: "void", targetId: "v1" },
  { id: "v3", at: KICKOFF + 36 * MINUTE, type: "void", targetId: "late1" },
];

describe("supabase event store keeps match corrections (MC9.1)", () => {
  it("round-trips late substitutions, goals and corrective voids unchanged, and they project identically", async () => {
    const { client, teamId } = await coach;
    const store = createMatchEventStore(client);
    const matchId = await createMatch(teamId);

    for (const event of LOG) {
      const result = await store.append(matchId, event);
      expect(result.ok, `append ${event.id}`).toBe(true);
    }
    // An exact retry of a correction stays idempotent (MC7.2, server side).
    const retried = await store.append(matchId, LOG[3]!);
    expect(retried.ok && retried.value.sequence).toBe(4);

    const listed = await store.list(matchId);
    expect(listed).toHaveLength(LOG.length);
    expect(listed.map((record) => record.sequence)).toEqual(LOG.map((_, index) => index + 1));
    for (const [index, record] of listed.entries()) {
      const { sequence, ...event } = record;
      expect(sequence).toBe(index + 1);
      expect(event).toEqual(LOG[index]);
      // What the server parses on the way in accepts what the database returns.
      expect(parseMatchEvent(event)).toEqual({ ok: true, value: LOG[index] });
    }

    // Reading back is the same data, so the projection matches the one of the in-memory log.
    const recorded = LOG.map((event, index) => ({ ...event, sequence: index + 1 }));
    const fromStore = projectMatch(listed, FORMAT_PRESETS.F7, KICKOFF + 60 * MINUTE);
    const fromMemory = projectMatch(recorded, FORMAT_PRESETS.F7, KICKOFF + 60 * MINUTE);
    expect(fromStore).toEqual(fromMemory);
    expect(fromStore.ok).toBe(true);
    if (fromStore.ok) {
      // g3 was voided then restored by v2, the late substitution is voided by v3: A played the full 20 minutes.
      expect(fromStore.value.score).toEqual({ own: 2, opponent: 1 });
      expect(fromStore.value.players.find((entry) => entry.playerId === "a")?.seconds).toBe(20 * 60);
    }
  });

  it("stores a late substitution that is not voided and recomputes minutes from it", async () => {
    const { client, teamId } = await coach;
    const store = createMatchEventStore(client);
    const matchId = await createMatch(teamId);
    const log = LOG.slice(0, 4);
    for (const event of log) await store.append(matchId, event);

    const listed = await store.list(matchId);
    const projection = projectMatch(listed, FORMAT_PRESETS.F7, KICKOFF + 60 * MINUTE);
    expect(projection.ok).toBe(true);
    if (projection.ok) {
      const seconds = (id: string) => projection.value.players.find((entry) => entry.playerId === id)?.seconds;
      expect(seconds("a")).toBe(10 * 60);
      expect(seconds("b")).toBe(10 * 60);
    }
  });
});
