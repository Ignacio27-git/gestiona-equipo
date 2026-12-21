import type { SyncTransport } from "@/application/match/sync-pending-events";

import { pushEventsAction, releaseRecordingAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";

/**
 * The network side of the sync cycle: the batch and release Server Actions behind the `SyncTransport` port. The
 * actions never redirect and answer closed refusals, so an expired session arrives as `sin-sesion` and every other
 * whole-call refusal is just "try later" (ES-14). A thrown network error is left to propagate: the cycle treats it as
 * transient.
 */
export function createActionTransport(teamId: string): SyncTransport {
  return {
    async push(matchId, events, fence) {
      const answer = await pushEventsAction({ teamId, matchId, events, fence });
      if (answer.ok) return { ok: true, results: answer.results, log: answer.log };
      return { ok: false, reason: answer.code === "sin-sesion" ? "session-expired" : "unavailable" };
    },
    async release(matchId, fence) {
      const answer = await releaseRecordingAction({ teamId, matchId, deviceId: fence.deviceId, epoch: fence.epoch });
      if (answer.ok) return { ok: true };
      switch (answer.code) {
        case "partido-reservado":
          return { ok: false, reason: "claim-lost" };
        case "partido-no-terminado":
          return { ok: false, reason: "not-over" };
        case "sin-sesion":
          return { ok: false, reason: "session-expired" };
        default:
          return { ok: false, reason: "unavailable" };
      }
    },
  };
}
