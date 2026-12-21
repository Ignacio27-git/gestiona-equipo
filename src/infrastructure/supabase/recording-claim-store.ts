import "server-only";

import { RecordingClaimLostError, type ClaimResponse, type RecordingClaimStore } from "@/application/match/recording-claim";

import { CLAIM_LOST, type QueryClient } from "./query-types";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isEpoch = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const isTime = (value: unknown): value is string | null => value === null || typeof value === "string";

/** The `{status, epoch, ...}` object the claim functions return; anything else is a broken backend. */
function toResponse(data: unknown): ClaimResponse {
  if (!isRecord(data) || !isEpoch(data.epoch)) throw new Error("Malformed claim answer");
  if (data.status === "granted") return { status: "granted", epoch: data.epoch };
  if (data.status === "held_by_other") {
    const claimedAt = data.claimed_at ?? null;
    const syncedAt = data.synced_at ?? null;
    if (!isTime(claimedAt) || !isTime(syncedAt)) throw new Error("Malformed claim answer");
    return { status: "held-by-other", epoch: data.epoch, claimedAt, syncedAt };
  }
  throw new Error("Malformed claim answer");
}

/**
 * The recording claim of a match under the caller's session: RLS decides who may touch the row and the SQL functions
 * keep the epoch rules. A refusal because the token is no longer current (SQLSTATE GE409) is thrown as
 * {@link RecordingClaimLostError}; every other failure is a plain error without backend text.
 */
export function createRecordingClaimStore(client: QueryClient): RecordingClaimStore {
  return {
    async claim(matchId, deviceId) {
      const { data, error } = await client.rpc("claim_match_recording", { p_match_id: matchId, p_device_id: deviceId });
      if (error) throw new Error("Could not claim the match");
      return toResponse(data);
    },

    async takeOver(matchId, deviceId, expectedEpoch) {
      const { data, error } = await client.rpc("take_over_match_recording", {
        p_match_id: matchId,
        p_device_id: deviceId,
        p_expected_epoch: expectedEpoch,
      });
      if (error?.code === CLAIM_LOST) throw new RecordingClaimLostError();
      if (error) throw new Error("Could not take over the match");
      const response = toResponse(data);
      if (response.status !== "granted") throw new Error("Malformed claim answer");
      return { epoch: response.epoch };
    },

    async release(matchId, deviceId, epoch) {
      const { error } = await client.rpc("release_match_recording", { p_match_id: matchId, p_device_id: deviceId, p_epoch: epoch });
      if (error?.code === CLAIM_LOST) throw new RecordingClaimLostError();
      if (error) throw new Error("Could not release the match");
    },
  };
}
