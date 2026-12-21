import { describe, expect, it } from "vitest";

import { RecordingClaimLostError } from "@/application/match/recording-claim";
import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createRecordingClaimStore } from "@/infrastructure/supabase/recording-claim-store";

const MATCH = "10000000-0000-4000-8000-000000000001";
const DEVICE = "d0000000-0000-4000-8000-00000000000d";

function store(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { claims: createRecordingClaimStore(fake.client), calls: fake.calls };
}

const answer = (data: unknown): Reply => ({ data, error: null });
const failure = (code: string): Reply => ({ data: null, error: { code, message: "secret detail" } });

describe("createRecordingClaimStore.claim", () => {
  it("calls the claim RPC and maps a granted answer to the epoch", async () => {
    const { claims, calls } = store(() => answer({ status: "granted", epoch: 3 }));

    expect(await claims.claim(MATCH, DEVICE)).toEqual({ status: "granted", epoch: 3 });
    expect(calls[0]?.root).toEqual(["rpc", "claim_match_recording", { p_match_id: MATCH, p_device_id: DEVICE }]);
  });

  it("maps held_by_other with the claim and last sync times", async () => {
    const { claims } = store(() =>
      answer({ status: "held_by_other", epoch: 2, claimed_at: "2026-12-21T10:00:00+00:00", synced_at: "2026-12-21T10:42:00+00:00" }),
    );

    expect(await claims.claim(MATCH, DEVICE)).toEqual({
      status: "held-by-other",
      epoch: 2,
      claimedAt: "2026-12-21T10:00:00+00:00",
      syncedAt: "2026-12-21T10:42:00+00:00",
    });
  });

  it("maps a missing last sync time to null", async () => {
    const { claims } = store(() => answer({ status: "held_by_other", epoch: 2, claimed_at: "2026-12-21T10:00:00+00:00", synced_at: null }));

    expect(await claims.claim(MATCH, DEVICE)).toMatchObject({ status: "held-by-other", syncedAt: null });
  });

  it("throws without echoing backend text on an RPC error", async () => {
    const { claims } = store(() => failure("P0002"));

    await expect(claims.claim(MATCH, DEVICE)).rejects.toThrow("Could not claim the match");
    await expect(claims.claim(MATCH, DEVICE)).rejects.not.toThrow(/secret/);
  });

  it.each([
    ["no data", null],
    ["an unknown status", { status: "weird", epoch: 1 }],
    ["a granted answer without an epoch", { status: "granted" }],
    ["a negative epoch", { status: "granted", epoch: -1 }],
    ["a held answer with a non-text time", { status: "held_by_other", epoch: 1, claimed_at: 5, synced_at: null }],
  ])("throws Malformed claim answer on %s", async (_name, data) => {
    const { claims } = store(() => answer(data));

    await expect(claims.claim(MATCH, DEVICE)).rejects.toThrow("Malformed claim answer");
  });
});

describe("createRecordingClaimStore.takeOver", () => {
  it("passes the expected epoch and returns the new epoch", async () => {
    const { claims, calls } = store(() => answer({ status: "granted", epoch: 4 }));

    expect(await claims.takeOver(MATCH, DEVICE, 3)).toEqual({ epoch: 4 });
    expect(calls[0]?.root).toEqual(["rpc", "take_over_match_recording", { p_match_id: MATCH, p_device_id: DEVICE, p_expected_epoch: 3 }]);
  });

  it("maps GE409 to RecordingClaimLostError", async () => {
    const { claims } = store(() => failure("GE409"));

    await expect(claims.takeOver(MATCH, DEVICE, 3)).rejects.toBeInstanceOf(RecordingClaimLostError);
  });

  it("throws a plain error for any other failure", async () => {
    const { claims } = store(() => failure("42501"));

    await expect(claims.takeOver(MATCH, DEVICE, 3)).rejects.toThrow("Could not take over the match");
    await expect(claims.takeOver(MATCH, DEVICE, 3)).rejects.not.toBeInstanceOf(RecordingClaimLostError);
  });

  it("throws Malformed claim answer when the reply has no epoch", async () => {
    const { claims } = store(() => answer({ status: "granted" }));

    await expect(claims.takeOver(MATCH, DEVICE, 3)).rejects.toThrow("Malformed claim answer");
  });
});

describe("createRecordingClaimStore.release", () => {
  it("passes the epoch the device holds", async () => {
    const { claims, calls } = store(() => answer({ status: "released", epoch: 3 }));

    await claims.release(MATCH, DEVICE, 3);

    expect(calls[0]?.root).toEqual(["rpc", "release_match_recording", { p_match_id: MATCH, p_device_id: DEVICE, p_epoch: 3 }]);
  });

  it("maps GE409 to RecordingClaimLostError and other failures to a plain error", async () => {
    await expect(store(() => failure("GE409")).claims.release(MATCH, DEVICE, 3)).rejects.toBeInstanceOf(RecordingClaimLostError);
    await expect(store(() => failure("42501")).claims.release(MATCH, DEVICE, 3)).rejects.toThrow("Could not release the match");
  });
});
