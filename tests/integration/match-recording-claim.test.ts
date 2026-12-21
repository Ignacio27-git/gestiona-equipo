// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { QueryClient } from "@/infrastructure/supabase/query-types";

import { admin, cleanup, createAnonClient, createClubAdmin, createCoach, createMatch, createTeammate, createTeamWithoutMembers, type Coach } from "./support";

// Claim and fence of the recording device (event-sync, WU1): claim RPCs, the fenced append_match_event and the
// guard trigger that keeps every direct write to the claim columns honest. Fictitious data, local stack only.

const GE409 = "GE409";
const DENIED = "42501";

let coachA: Coach;
let coachB: Pick<Coach, "userId" | "client">;
let stranger: Coach;
let clubAdmin: Pick<Coach, "userId" | "client">;
let openTeamId: string;

beforeAll(async () => {
  coachA = await createCoach("claim-a");
  coachB = await createTeammate(coachA.teamId, "claim-b");
  stranger = await createCoach("claim-stranger");
  clubAdmin = await createClubAdmin("claim-admin");
  openTeamId = await createTeamWithoutMembers("claim-open");
});

afterAll(cleanup);

type Claimant = Pick<Coach, "userId" | "client">;

interface Answer {
  readonly data: unknown;
  readonly error: { code?: string } | null;
}

const claim = (who: Claimant, matchId: string, deviceId: string): PromiseLike<Answer> =>
  who.client.rpc("claim_match_recording", { p_match_id: matchId, p_device_id: deviceId });
const takeOver = (who: Claimant, matchId: string, deviceId: string, expectedEpoch: number): PromiseLike<Answer> =>
  who.client.rpc("take_over_match_recording", { p_match_id: matchId, p_device_id: deviceId, p_expected_epoch: expectedEpoch });
const release = (who: Claimant, matchId: string, deviceId: string, epoch: number): PromiseLike<Answer> =>
  who.client.rpc("release_match_recording", { p_match_id: matchId, p_device_id: deviceId, p_epoch: epoch });
const append = (who: Claimant, matchId: string, event: Record<string, unknown>, fence?: { deviceId: string; epoch: number }): PromiseLike<Answer> =>
  who.client.rpc("append_match_event", {
    p_match_id: matchId,
    p_event: event,
    ...(fence === undefined ? {} : { p_device_id: fence.deviceId, p_epoch: fence.epoch }),
  });

const event = (id: string): Record<string, unknown> => ({ id, at: 1_000, type: "clock-paused" });

async function granted(who: Claimant, matchId: string, deviceId: string): Promise<number> {
  const answer = await claim(who, matchId, deviceId);
  expect(answer.error).toBeNull();
  const value = answer.data as { status: string; epoch: number };
  expect(value.status).toBe("granted");
  return value.epoch;
}

async function matchRow(matchId: string) {
  const { data, error } = await admin
    .from("matches")
    .select("recording_device_id,recording_user_id,recording_epoch,recording_claimed_at,recording_synced_at")
    .eq("id", matchId)
    .single();
  if (error) throw new Error(`Could not read the match: ${error.message}`);
  return data as {
    recording_device_id: string | null;
    recording_user_id: string | null;
    recording_epoch: number;
    recording_claimed_at: string | null;
    recording_synced_at: string | null;
  };
}

async function storedIds(matchId: string): Promise<string[]> {
  const { data, error } = await admin.from("match_events").select("event_id").eq("match_id", matchId).order("sequence", { ascending: true });
  if (error) throw new Error(`Could not read the events: ${error.message}`);
  return (data ?? []).map((row) => row.event_id as string);
}

const directUpdate = (who: Claimant, matchId: string, values: Record<string, unknown>): PromiseLike<Answer> =>
  who.client.from("matches").update(values).eq("id", matchId);

describe("claim_match_recording", () => {
  it("S34 grants the first claim with an epoch of at least 1 and records device, user and claim time", async () => {
    const matchId = await createMatch(coachA.teamId);
    const device = randomUUID();

    const answer = await claim(coachA, matchId, device);

    expect(answer.error).toBeNull();
    expect(answer.data).toMatchObject({ status: "granted", epoch: 1 });
    const row = await matchRow(matchId);
    expect(row).toMatchObject({ recording_device_id: device, recording_user_id: coachA.userId, recording_epoch: 1, recording_synced_at: null });
    expect(row.recording_claimed_at).not.toBeNull();
  });

  it("S35 keeps the epoch when the same device opens the match again", async () => {
    const matchId = await createMatch(coachA.teamId);
    const device = randomUUID();
    const first = await granted(coachA, matchId, device);
    const before = await matchRow(matchId);

    const second = await granted(coachA, matchId, device);

    expect(second).toBe(first);
    expect(await matchRow(matchId)).toEqual(before);
  });

  it("S36 refuses a user who cannot see the match and changes nothing", async () => {
    const matchId = await createMatch(coachA.teamId);

    const answer = await claim(stranger, matchId, randomUUID());

    expect(answer.error?.code).toBe("P0002");
    expect(await matchRow(matchId)).toMatchObject({ recording_device_id: null, recording_user_id: null, recording_epoch: 0 });
  });

  it("S36.1 lets a club admin who is not on the team claim and take over", async () => {
    const matchId = await createMatch(openTeamId);
    const adminDevice = randomUUID();

    const epoch = await granted(clubAdmin, matchId, adminDevice);
    expect(await matchRow(matchId)).toMatchObject({ recording_user_id: clubAdmin.userId, recording_epoch: epoch });

    const taken = await takeOver(clubAdmin, matchId, randomUUID(), epoch);
    expect(taken.error).toBeNull();
    expect(taken.data).toMatchObject({ status: "granted", epoch: epoch + 1 });
  });

  it("S37 answers held_by_other with the epoch, the claim time and the last sync time, and changes nothing", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);
    const before = await matchRow(matchId);

    const answer = await claim(coachB, matchId, randomUUID());

    expect(answer.error).toBeNull();
    expect(answer.data).toEqual({ status: "held_by_other", epoch, claimed_at: before.recording_claimed_at, synced_at: null });
    expect(await matchRow(matchId)).toEqual(before);
  });

  it("S37 reports the last accepted push time of the holder", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);
    await append(coachA, matchId, event("e1"), { deviceId: deviceA, epoch });

    const answer = await claim(coachB, matchId, randomUUID());

    const value = answer.data as { status: string; synced_at: string | null };
    expect(value.status).toBe("held_by_other");
    expect(value.synced_at).toBe((await matchRow(matchId)).recording_synced_at);
    expect(value.synced_at).not.toBeNull();
  });
});

describe("take_over_match_recording", () => {
  it("S41/S43 moves the claim to another coach of the team, raises the epoch and resets the last sync time", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const deviceB = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);
    await append(coachA, matchId, event("e1"), { deviceId: deviceA, epoch });
    expect((await matchRow(matchId)).recording_synced_at).not.toBeNull();

    const answer = await takeOver(coachB, matchId, deviceB, epoch);

    expect(answer.error).toBeNull();
    expect(answer.data).toMatchObject({ status: "granted", epoch: epoch + 1 });
    expect(await matchRow(matchId)).toMatchObject({
      recording_device_id: deviceB,
      recording_user_id: coachB.userId,
      recording_epoch: epoch + 1,
      recording_synced_at: null,
    });
  });

  it("S43.2 raises GE409 when the expected epoch is stale and changes nothing", async () => {
    const matchId = await createMatch(coachA.teamId);
    const epoch = await granted(coachA, matchId, randomUUID());
    await takeOver(coachB, matchId, randomUUID(), epoch);
    const before = await matchRow(matchId);

    const answer = await takeOver(coachA, matchId, randomUUID(), epoch);

    expect(answer.error?.code).toBe(GE409);
    expect(await matchRow(matchId)).toEqual(before);
  });
});

describe("release_match_recording", () => {
  it("S49.1 clears holder device and user, keeps the epoch and the next claim is epoch + 1", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);

    const answer = await release(coachA, matchId, deviceA, epoch);

    expect(answer.error).toBeNull();
    expect(await matchRow(matchId)).toMatchObject({ recording_device_id: null, recording_user_id: null, recording_epoch: epoch });
    expect(await granted(coachB, matchId, randomUUID())).toBe(epoch + 1);
  });

  it("refuses a release from a device that does not hold the claim", async () => {
    const matchId = await createMatch(coachA.teamId);
    const epoch = await granted(coachA, matchId, randomUUID());
    const before = await matchRow(matchId);

    const answer = await release(coachB, matchId, randomUUID(), epoch);

    expect(answer.error?.code).toBe(GE409);
    expect(await matchRow(matchId)).toEqual(before);
  });

  it("refuses a release with a stale epoch", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);

    const answer = await release(coachA, matchId, deviceA, epoch - 1);

    expect(answer.error?.code).toBe(GE409);
    expect((await matchRow(matchId)).recording_device_id).toBe(deviceA);
  });
});

describe("append_match_event fence", () => {
  it("S46 stores a fenced event of the holder and sets the last sync time", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);

    const answer = await append(coachA, matchId, event("e1"), { deviceId: deviceA, epoch });

    expect(answer.error).toBeNull();
    expect(answer.data).toMatchObject({ sequence: 1, event: { id: "e1" } });
    expect(await storedIds(matchId)).toEqual(["e1"]);
    expect((await matchRow(matchId)).recording_synced_at).not.toBeNull();
  });

  it("S44 rejects a stale epoch after a takeover with GE409 and leaves the log unchanged", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);
    await append(coachA, matchId, event("e1"), { deviceId: deviceA, epoch });
    await takeOver(coachB, matchId, randomUUID(), epoch);

    const answer = await append(coachA, matchId, event("e2"), { deviceId: deviceA, epoch });

    expect(answer.error?.code).toBe(GE409);
    expect(await storedIds(matchId)).toEqual(["e1"]);
  });

  it("S47.1 rejects a token-less append on a claimed match", async () => {
    const matchId = await createMatch(coachA.teamId);
    await granted(coachA, matchId, randomUUID());

    const answer = await append(coachA, matchId, event("e1"));

    expect(answer.error?.code).toBe(GE409);
    expect(await storedIds(matchId)).toEqual([]);
  });

  it("S47.2 accepts a token-less append on an unclaimed match and leaves the claim columns alone", async () => {
    const matchId = await createMatch(coachA.teamId);

    const answer = await append(coachA, matchId, event("e1"));

    expect(answer.error).toBeNull();
    expect(await storedIds(matchId)).toEqual(["e1"]);
    expect(await matchRow(matchId)).toMatchObject({ recording_device_id: null, recording_epoch: 0, recording_synced_at: null });
  });

  it("rejects a fenced append on an unclaimed match: a token never invents a claim", async () => {
    const matchId = await createMatch(coachA.teamId);

    const answer = await append(coachA, matchId, event("e1"), { deviceId: randomUUID(), epoch: 0 });

    expect(answer.error?.code).toBe(GE409);
    expect(await storedIds(matchId)).toEqual([]);
  });

  it("S5.1/S2 answers a replay of a stored event with the stored row even after a takeover", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);
    await append(coachA, matchId, event("e1"), { deviceId: deviceA, epoch });
    await takeOver(coachB, matchId, randomUUID(), epoch);

    const replay = await append(coachA, matchId, event("e1"), { deviceId: deviceA, epoch });

    expect(replay.error).toBeNull();
    expect(replay.data).toMatchObject({ sequence: 1, event: { id: "e1" } });
    expect(await storedIds(matchId)).toEqual(["e1"]);
  });

  it("S52 rejects a push after release that still carries the old epoch", async () => {
    const matchId = await createMatch(coachA.teamId);
    const deviceA = randomUUID();
    const epoch = await granted(coachA, matchId, deviceA);
    await release(coachA, matchId, deviceA, epoch);

    const answer = await append(coachA, matchId, event("e1"), { deviceId: deviceA, epoch });

    expect(answer.error?.code).toBe(GE409);
    expect(await storedIds(matchId)).toEqual([]);
  });
});

describe("guard_recording_claim trigger", () => {
  async function claimed(): Promise<{ matchId: string; device: string; epoch: number }> {
    const matchId = await createMatch(coachA.teamId);
    const device = randomUUID();
    return { matchId, device, epoch: await granted(coachA, matchId, device) };
  }

  it("accepts a valid direct takeover (+1, own user), so the rules below are not a blanket refusal", async () => {
    const { matchId, epoch } = await claimed();
    const device = randomUUID();

    const answer = await directUpdate(coachB, matchId, { recording_device_id: device, recording_user_id: coachB.userId, recording_epoch: epoch + 1 });

    expect(answer.error).toBeNull();
    expect(await matchRow(matchId)).toMatchObject({ recording_device_id: device, recording_epoch: epoch + 1 });
  });

  it("1 rejects an epoch rewind", async () => {
    const { matchId, epoch } = await claimed();
    await takeOver(coachB, matchId, randomUUID(), epoch);

    const answer = await directUpdate(coachB, matchId, { recording_epoch: epoch });

    expect(answer.error?.code).toBe(DENIED);
    expect((await matchRow(matchId)).recording_epoch).toBe(epoch + 1);
  });

  it("2 rejects a device change without epoch + 1", async () => {
    const { matchId, epoch } = await claimed();

    const answer = await directUpdate(coachB, matchId, { recording_device_id: randomUUID(), recording_user_id: coachB.userId, recording_epoch: epoch });

    expect(answer.error?.code).toBe(DENIED);
    expect((await matchRow(matchId)).recording_user_id).toBe(coachA.userId);
  });

  it("2 rejects setting a holder on an unclaimed row without epoch + 1", async () => {
    const matchId = await createMatch(coachA.teamId);

    const answer = await directUpdate(coachA, matchId, { recording_device_id: randomUUID(), recording_user_id: coachA.userId, recording_epoch: 0 });

    expect(answer.error?.code).toBe(DENIED);
    expect((await matchRow(matchId)).recording_device_id).toBeNull();
  });

  it("3 rejects clearing the holder together with an epoch change", async () => {
    const { matchId, device, epoch } = await claimed();

    const answer = await directUpdate(coachA, matchId, { recording_device_id: null, recording_user_id: null, recording_epoch: epoch + 1 });

    expect(answer.error?.code).toBe(DENIED);
    expect((await matchRow(matchId)).recording_device_id).toBe(device);
  });

  it("4 rejects a device without a user and a user without a device", async () => {
    const { matchId, device } = await claimed();

    const noUser = await directUpdate(coachA, matchId, { recording_user_id: null });
    const noDevice = await directUpdate(coachA, matchId, { recording_device_id: null });

    expect(noUser.error?.code).toBe(DENIED);
    expect(noDevice.error?.code).toBe(DENIED);
    expect(await matchRow(matchId)).toMatchObject({ recording_device_id: device, recording_user_id: coachA.userId });
  });

  it("5 rejects a holder user that is not the caller", async () => {
    const { matchId, epoch } = await claimed();

    const answer = await directUpdate(coachA, matchId, { recording_device_id: randomUUID(), recording_user_id: coachB.userId, recording_epoch: epoch + 1 });

    expect(answer.error?.code).toBe(DENIED);
    expect((await matchRow(matchId)).recording_user_id).toBe(coachA.userId);
  });

  it("6 lets the same holder change only the last sync time", async () => {
    const { matchId } = await claimed();
    const stamp = new Date().toISOString();

    const other = await directUpdate(coachA, matchId, { recording_claimed_at: stamp });
    const synced = await directUpdate(coachA, matchId, { recording_synced_at: stamp });

    expect(other.error?.code).toBe(DENIED);
    expect(synced.error).toBeNull();
    const row = await matchRow(matchId);
    expect(new Date(row.recording_synced_at as string).toISOString()).toBe(stamp);
    expect(new Date(row.recording_claimed_at as string).toISOString()).not.toBe(stamp);
  });

  it("keeps the match when the holder's account is removed (the claim columns are cleared by the referential action)", async () => {
    const matchId = await createMatch(coachA.teamId);
    const leaver = await createTeammate(coachA.teamId, "claim-leaver");
    await granted(leaver, matchId, randomUUID());

    const removed = await admin.auth.admin.deleteUser(leaver.userId);

    expect(removed.error).toBeNull();
    expect(await matchRow(matchId)).toMatchObject({ recording_user_id: null, recording_epoch: 1 });
  });
});

describe("permissions", () => {
  it("denies the anon role execute on the claim functions and the append", async () => {
    const anon: QueryClient = createAnonClient();
    const matchId = await createMatch(coachA.teamId);
    const device = randomUUID();
    const calls: [string, Record<string, unknown>][] = [
      ["claim_match_recording", { p_match_id: matchId, p_device_id: device }],
      ["take_over_match_recording", { p_match_id: matchId, p_device_id: device, p_expected_epoch: 0 }],
      ["release_match_recording", { p_match_id: matchId, p_device_id: device, p_epoch: 0 }],
      ["append_match_event", { p_match_id: matchId, p_event: event("e1") }],
    ];

    for (const [name, args] of calls) {
      const answer: Answer = await anon.rpc(name, args);
      expect(answer.error?.code, name).toBe(DENIED);
    }
    expect(await matchRow(matchId)).toMatchObject({ recording_device_id: null, recording_epoch: 0 });
    expect(await storedIds(matchId)).toEqual([]);
  });
});
