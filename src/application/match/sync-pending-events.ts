import type { MatchEvent, RecordedEvent } from "@/domain/match";

import type { ConfirmedEvent, LocalEventLog } from "./local-log";
import { MAX_PUSH_BATCH, type PermanentReason, type PushOutcome, type TransientReason } from "./push-events";
import { handleClaimLost, type RecordingFence } from "./recording-claim";

/** A batch is never larger than the server accepts (ES-1). */
export const MAX_SYNC_BATCH = MAX_PUSH_BATCH;

/** A rejected outcome as the client receives it: the server adds the coach's Spanish text. */
export type RejectedWire = Extract<PushOutcome, { status: "rejected" }> & { readonly message?: string };

/** One outcome of a pushed batch as the client receives it. */
export type WireOutcome = Exclude<PushOutcome, { status: "rejected" }> | RejectedWire;

/**
 * What the transport answers for one batch. `ok: false` means the call as a whole did not work (the network, a
 * closed refusal, an expired session): every row stays pending (ES-14).
 */
export type PushTransportResult =
  | { readonly ok: true; readonly results: readonly WireOutcome[]; readonly log: readonly RecordedEvent[] | null }
  | { readonly ok: false; readonly reason: TransientReason };

/**
 * The network, behind a port so the cycle stays pure: the console wires it to the Server Actions, tests to a fake
 * server. Implementations may throw; the cycle treats that as a transient failure.
 */
export interface SyncTransport {
  push(matchId: string, events: readonly MatchEvent[], fence: RecordingFence): Promise<PushTransportResult>;
}

export interface SyncDeps {
  readonly log: LocalEventLog;
  readonly transport: SyncTransport;
  /** The instant orphans are stamped and rows marked synced with: an input, never read from a clock here (D-04). */
  readonly now: () => number;
}

/** How one run ended. The engine turns it into its state (stall, backoff, claim gate). */
export type SyncResult =
  /** Nothing pending and nothing owed: no request was made (S14). */
  | { readonly kind: "idle" }
  /** No held claim (never claimed, released, or reopened offline): nothing may be uploaded yet. */
  | { readonly kind: "no-claim" }
  | { readonly kind: "synced"; readonly pushed: number }
  /** A permanent rejection (ES-4): the head of the queue named here and everything after it stay pending. */
  | { readonly kind: "stalled"; readonly eventId: string; readonly reason: PermanentReason; readonly message: string }
  /** The claim is gone (MRC-5). `orphaned` is true when this run found out and moved the rows out of the queue. */
  | { readonly kind: "claim-lost"; readonly orphaned: boolean }
  /** A failure worth retrying later. */
  | { readonly kind: "transient"; readonly reason: TransientReason };

const stripSequence = ({ sequence, ...event }: RecordedEvent): MatchEvent => {
  void sequence;
  return event as MatchEvent;
};

async function push(deps: SyncDeps, matchId: string, events: readonly MatchEvent[], fence: RecordingFence): Promise<PushTransportResult> {
  try {
    return await deps.transport.push(matchId, events, fence);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * One upload cycle of one match (ES-1 to ES-9, MRC-5). Pending rows go out in order, at most
 * {@link MAX_SYNC_BATCH} per request, under the claim token the device holds; after each response the confirmed rows
 * become synced at the server's sequences and the events the device never saw are adopted (`markSynced`). The first
 * rejected or transient outcome ends the run: a permanent rejection stalls, `claim-lost` orphans the pending rows,
 * anything else is retried later. The claim is never released here, not even on an ended match: it is kept while the
 * console is open so corrections can follow (PD-8, S49.3); leaving the console releases it (`release-on-leave.ts`).
 * With no pending rows (orphans do not count) it makes no request at all.
 */
export async function syncPendingEvents(deps: SyncDeps, matchId: string): Promise<SyncResult> {
  const { log } = deps;
  const id = matchId as Parameters<LocalEventLog["list"]>[0];
  const claim = await log.getClaim(matchId);
  if (claim !== null && claim.status === "lost") return { kind: "claim-lost", orphaned: false };

  let pending = await log.pendingRecords(id);
  if (pending.length === 0) return { kind: "idle" };
  if (claim === null || claim.status !== "held") return { kind: "no-claim" };

  const fence: RecordingFence = { deviceId: claim.deviceId, epoch: claim.epoch };
  let pushed = 0;

  while (pending.length > 0) {
    const batch = pending.slice(0, MAX_SYNC_BATCH);
    const answer = await push(deps, matchId, batch.map(stripSequence), fence);
    if (!answer.ok) return { kind: "transient", reason: answer.reason };

    const confirmed: ConfirmedEvent[] = [];
    let failure: WireOutcome | null = null;
    for (const outcome of answer.results) {
      if (outcome.status === "stored" || outcome.status === "already-present") confirmed.push({ eventId: outcome.eventId, sequence: outcome.sequence });
      else if (outcome.status !== "skipped" && failure === null) failure = outcome;
    }

    if (confirmed.length > 0) {
      const marked = await log.markSynced(id, confirmed, answer.log ?? [], deps.now());
      if (!marked.ok) return { kind: "transient", reason: "unavailable" };
      pushed += confirmed.length;
    }

    if (failure !== null) {
      if (failure.status === "transient") return { kind: "transient", reason: failure.reason };
      if (failure.status === "rejected") {
        if (failure.reason === "claim-lost") return { kind: "claim-lost", orphaned: await handleClaimLost(log, matchId, deps.now()) };
        return { kind: "stalled", eventId: failure.eventId, reason: failure.reason, message: failure.message ?? "" };
      }
    }
    if (confirmed.length === 0) return { kind: "transient", reason: "unavailable" };

    pending = await log.pendingRecords(id);
  }

  return { kind: "synced", pushed };
}
