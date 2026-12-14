// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeEventStoreContract } from "@/application/match/event-store.contract";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";

import { cleanup, createCoach, createMatch, type Coach } from "./support";

let coach: Promise<Coach>;
let stranger: Promise<Coach>;

beforeAll(async () => {
  coach = createCoach("coach");
  stranger = createCoach("stranger");
  await Promise.all([coach, stranger]);
});

afterAll(cleanup);

describeEventStoreContract("supabase event store", async () => {
  const { client, teamId } = await coach;
  return {
    store: createMatchEventStore(client),
    matchIds: [await createMatch(teamId), await createMatch(teamId)],
    unknownMatchId: randomUUID(),
  };
});

describe("supabase event store under RLS and concurrency", () => {
  it("assigns distinct, gapless sequences to concurrent appends", async () => {
    const { client, teamId } = await coach;
    const store = createMatchEventStore(client);
    const matchId = await createMatch(teamId);

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => store.append(matchId, { id: `c${n}`, at: n * 1_000, type: "clock-paused" })),
    );

    expect(results.every((result) => result.ok)).toBe(true);
    const listed = await store.list(matchId);
    expect(listed.map((record) => record.sequence)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(listed.map((record) => record.id)).size).toBe(5);
  });

  it("refuses to append to, and shows nothing of, a match of another team", async () => {
    const owner = await coach;
    const matchId = await createMatch(owner.teamId);
    await createMatchEventStore(owner.client).append(matchId, { id: "e1", at: 1_000, type: "period-started" });

    const outsider = createMatchEventStore((await stranger).client);

    await expect(outsider.append(matchId, { id: "x1", at: 2_000, type: "clock-paused" })).rejects.toThrow("Could not append the event");
    expect(await outsider.list(matchId)).toEqual([]);
    expect(await createMatchEventStore(owner.client).list(matchId)).toEqual([{ id: "e1", at: 1_000, type: "period-started", sequence: 1 }]);
  });
});
