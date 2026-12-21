// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RecordingClaimLostError } from "@/application/match/recording-claim";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";
import { createRecordingClaimStore } from "@/infrastructure/supabase/recording-claim-store";

import { cleanup, createCoach, createMatch, createTeammate, type Coach } from "./support";

// The adapters against the real SQL functions: argument names, jsonb answers and the GE409 mapping.

let owner: Coach;
let mate: Awaited<ReturnType<typeof createTeammate>>;

beforeAll(async () => {
  owner = await createCoach("claim-store-a");
  mate = await createTeammate(owner.teamId, "claim-store-b");
});

afterAll(cleanup);

const start = { id: "e1", at: 1_000, type: "period-started" } as const;

describe("recording claim store over Supabase", () => {
  it("claims, reports another device's claim with its times, takes over and releases", async () => {
    const matchId = await createMatch(owner.teamId);
    const deviceA = randomUUID();
    const deviceB = randomUUID();
    const a = createRecordingClaimStore(owner.client);
    const b = createRecordingClaimStore(mate.client);

    expect(await a.claim(matchId, deviceA)).toEqual({ status: "granted", epoch: 1 });
    const held = await b.claim(matchId, deviceB);
    expect(held).toMatchObject({ status: "held-by-other", epoch: 1, syncedAt: null });
    expect(held.status === "held-by-other" && typeof held.claimedAt).toBe("string");

    expect(await b.takeOver(matchId, deviceB, 1)).toEqual({ epoch: 2 });
    await expect(a.takeOver(matchId, deviceA, 1)).rejects.toBeInstanceOf(RecordingClaimLostError);
    await expect(a.release(matchId, deviceA, 1)).rejects.toBeInstanceOf(RecordingClaimLostError);

    await b.release(matchId, deviceB, 2);
    expect(await a.claim(matchId, deviceA)).toEqual({ status: "granted", epoch: 3 });
  });

  it("fences appends: the holder's token is accepted, a stale or missing token is claim-lost", async () => {
    const matchId = await createMatch(owner.teamId);
    const deviceA = randomUUID();
    const claims = createRecordingClaimStore(owner.client);
    await claims.claim(matchId, deviceA);

    const holder = createMatchEventStore(owner.client, { deviceId: deviceA, epoch: 1 });
    expect(await holder.append(matchId, start)).toEqual({ ok: true, value: { ...start, sequence: 1 } });

    const stale = createMatchEventStore(owner.client, { deviceId: deviceA, epoch: 0 });
    await expect(stale.append(matchId, { id: "e2", at: 2_000, type: "clock-paused" })).rejects.toBeInstanceOf(RecordingClaimLostError);
    const tokenless = createMatchEventStore(owner.client);
    await expect(tokenless.append(matchId, { id: "e3", at: 3_000, type: "clock-paused" })).rejects.toBeInstanceOf(RecordingClaimLostError);
    expect((await holder.list(matchId)).map((record) => record.id)).toEqual(["e1"]);

    // The stored event is still recognized by a device that lost the claim: replay before fence.
    await createRecordingClaimStore(mate.client).takeOver(matchId, randomUUID(), 1);
    expect(await holder.append(matchId, start)).toEqual({ ok: true, value: { ...start, sequence: 1 } });
  });
});
