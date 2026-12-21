import type { SyncTransport } from "@/application/match/sync-pending-events";

import { pushEventsAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";

/**
 * The network side of the sync cycle: the batch Server Action behind the `SyncTransport` port. The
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
  };
}
