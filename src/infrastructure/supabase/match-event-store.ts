import "server-only";

import { MalformedEventLogError, type MatchEventStore } from "@/application/match/event-store";
import { RecordingClaimLostError, type RecordingFence } from "@/application/match/recording-claim";
import { sameEventContent, type MatchEvent, type RecordedEvent } from "@/domain/match";
import { err, ok } from "@/domain/shared/result";

import { CLAIM_LOST, type QueryClient } from "./query-types";

/** Rebuilds a recorded event from a `{sequence, event}` row; the table is only written through our own code. */
function toRecorded(row: unknown): RecordedEvent {
  const { sequence, event } = (typeof row === "object" && row !== null ? row : {}) as Record<string, unknown>;
  const fields = (typeof event === "object" && event !== null && !Array.isArray(event) ? event : {}) as Record<string, unknown>;
  if (
    !Number.isInteger(sequence) ||
    (sequence as number) < 1 ||
    typeof fields.id !== "string" ||
    !Number.isSafeInteger(fields.at) ||
    typeof fields.type !== "string"
  ) {
    throw new MalformedEventLogError();
  }
  return { ...(fields as unknown as MatchEvent), sequence: sequence as number };
}

/**
 * Match events under the caller's session: RLS decides what is visible and the `append_match_event` RPC assigns the
 * per-match sequence race-free. The RPC answers with the stored row when the id already exists, so an exact retry is
 * a success and the same id with other content is reported as a `duplicate` error value (D-12). There is no update
 * or delete (D-11).
 *
 * With a `fence` the claim token travels with every append and the server checks it atomically with the insert
 * (MRC-5); without one only an unclaimed match accepts the write. A refusal (SQLSTATE GE409) is thrown as
 * {@link RecordingClaimLostError} so the use case can report `claim-lost`.
 */
export function createMatchEventStore(client: QueryClient, fence?: RecordingFence): MatchEventStore {
  return {
    async append(matchId, event) {
      const args = {
        p_match_id: matchId,
        p_event: event,
        ...(fence === undefined ? {} : { p_device_id: fence.deviceId, p_epoch: fence.epoch }),
      };
      const { data, error } = await client.rpc("append_match_event", args);
      if (error?.code === CLAIM_LOST) throw new RecordingClaimLostError();
      if (error) throw new Error("Could not append the event");
      const record = toRecorded(data);
      return sameEventContent(record, event) ? ok(record) : err([{ field: "eventId", code: "duplicate", eventId: event.id }]);
    },

    async list(matchId) {
      const { data, error } = await client
        .from("match_events")
        .select("sequence,event")
        .eq("match_id", matchId)
        .order("sequence", { ascending: true });
      if (error) throw new Error("Could not load the events");
      return (Array.isArray(data) ? data : []).map(toRecorded);
    },
  };
}
