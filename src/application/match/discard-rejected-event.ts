import type { MatchId } from "@/domain/match";
import type { Result } from "@/domain/shared/result";

import type { DiscardRefusal, LocalEventLog } from "./local-log";

/**
 * "Descartar este evento" (ES-4.1, PD-5): the coach gives up the event the server refused for good. Only the stalled
 * head of the queue, a row that never reached the server, can go; the later pending rows are renumbered in the same
 * transaction. It changes no server data. Resuming the queue is the caller's `retry` on the sync engine, and the
 * correction is a new event (D-11). The one deletion of a pending row the spec allows (LES-6c).
 */
export function discardRejectedEvent(log: LocalEventLog, matchId: MatchId, stalledEventId: string): Promise<Result<void, DiscardRefusal>> {
  return log.discardRejected(matchId, stalledEventId);
}
