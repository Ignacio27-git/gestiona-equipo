import { describe, expect, it } from "vitest";

import { RecordingClaimLostError } from "@/application/match/recording-claim";
import type { MatchId } from "@/domain/match";

import { createInMemoryRecordingClaims } from "./in-memory-claims";

const MATCH = "m1" as MatchId;

describe("in-memory recording claims", () => {
  it("grants epoch 1 to the first device, the same epoch to it again and reports another device as holder", async () => {
    const claims = createInMemoryRecordingClaims();

    expect(await claims.claim(MATCH, "a")).toEqual({ status: "granted", epoch: 1 });
    expect(await claims.claim(MATCH, "a")).toEqual({ status: "granted", epoch: 1 });
    expect(await claims.claim(MATCH, "b")).toMatchObject({ status: "held-by-other", epoch: 1 });
  });

  it("takes over with the expected epoch and refuses a stale one with RecordingClaimLostError", async () => {
    const claims = createInMemoryRecordingClaims();
    await claims.claim(MATCH, "a");

    expect(await claims.takeOver(MATCH, "b", 1)).toEqual({ epoch: 2 });
    await expect(claims.takeOver(MATCH, "a", 1)).rejects.toBeInstanceOf(RecordingClaimLostError);
  });

  it("releases only for the holder at the current epoch and keeps the epoch", async () => {
    const claims = createInMemoryRecordingClaims();
    await claims.claim(MATCH, "a");

    await expect(claims.release(MATCH, "b", 1)).rejects.toBeInstanceOf(RecordingClaimLostError);
    await expect(claims.release(MATCH, "a", 0)).rejects.toBeInstanceOf(RecordingClaimLostError);
    await claims.release(MATCH, "a", 1);

    expect(await claims.claim(MATCH, "b")).toEqual({ status: "granted", epoch: 2 });
  });
});
