import { projectMatch, type MatchEvent, type RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import { isMatchOver } from "./live-view";
import type { ConfirmedEvent, LocalEventLog } from "./local-log";
import { MAX_PUSH_BATCH, type PermanentReason, type PushOutcome, type TransientReason } from "./push-events";
import { handleClaimLost, type LocalClaim, type RecordingFence } from "./recording-claim";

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

/** What the server answers to a release (MRC-7). */
export type ReleaseTransportResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "claim-lost" | "not-over" | TransientReason };

/**
 * The network, behind a port so the cycle stays pure: the console wires it to the Server Actions, tests to a fake
 * server. Implementations may throw; the cycle treats that as a transient failure.
 */
export interface SyncTransport {
  push(matchId: string, events: readonly MatchEvent[], fence: RecordingFence): Promise<PushTransportResult>;
  release(matchId: string, fence: RecordingFence): Promise<ReleaseTransportResult>;
}

export interface SyncDeps {
  readonly log: LocalEventLog;
  readonly transport: SyncTransport;
  /** The instant orphans are stamped and rows marked synced with: an input, never read from a clock here (D-04). */
  readonly now: () => number;
  /** The match's frozen format: it decides whether the local log says the match is over. */
  readonly format: MatchFormat;
}

/** How one run ended. The engine turns it into its state (stall, backoff, claim gate). */
export type SyncResult =
  /** Nothing pending and nothing owed: no request was made (S14). */
  | { readonly kind: "idle" }
  /** No held claim (never claimed, released, or reopened offline): nothing may be uploaded yet. */
  | { readonly kind: "no-claim" }
  | { readonly kind: "synced"; readonly pushed: number; readonly released: boolean }
  /** A permanent rejection (ES-4): the head of the queue named here and everything after it stay pending. */
  | { readonly kind: "stalled"; readonly eventId: string; readonly reason: PermanentReason; readonly message: string }
  /** The claim is gone (MRC-5). `orphaned` is true when this run found out and moved the rows out of the queue. */
  | { readonly kind: "claim-lost"; readonly orphaned: boolean }
  /** A failure worth retrying later; `releaseOwed` is true when the upload is done but the release still is not. */
  | { readonly kind: "transient"; readonly reason: TransientReason; readonly releaseOwed: boolean };

export interface SyncOptions {
  /** A previous run finished the upload but could not release: try the release even with nothing to push. */
  readonly releaseOwed?: boolean;
}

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

/** Whether the device's own log says the match is over (the same fold the server release use case applies). */
async function matchIsOver(deps: SyncDeps, matchId: string): Promise<boolean> {
  const events = await deps.log.list(matchId as Parameters<LocalEventLog["list"]>[0]);
  const projected = projectMatch(events, deps.format, events.reduce((latest, event) => Math.max(latest, event.at), 0));
  return projected.ok && isMatchOver(projected.value.clock.state, projected.value.clock.period, deps.format);
}

/**
 * Ends a run with nothing left pending: when the match is over the claim is released (MRC-7), otherwise the run is
 * simply synced.
 */
async function releaseIfDone(deps: SyncDeps, matchId: string, claim: LocalClaim, pushed: number): Promise<SyncResult> {
  if (!(await matchIsOver(deps, matchId))) return { kind: "synced", pushed, released: false };
  let answer: ReleaseTransportResult;
  try {
    answer = await deps.transport.release(matchId, { deviceId: claim.deviceId, epoch: claim.epoch });
  } catch {
    answer = { ok: false, reason: "unavailable" };
  }
  if (answer.ok) {
    await deps.log.setClaim({ ...claim, status: "released" });
    return { kind: "synced", pushed, released: true };
  }
  if (answer.reason === "claim-lost") return { kind: "claim-lost", orphaned: await handleClaimLost(deps.log, matchId, deps.now()) };
  if (answer.reason === "not-over") return { kind: "synced", pushed, released: false };
  return { kind: "transient", reason: answer.reason, releaseOwed: true };
}

/**
 * One upload cycle of one match (ES-1 to ES-9, MRC-5, MRC-7). Pending rows go out in order, at most
 * {@link MAX_SYNC_BATCH} per request, under the claim token the device holds; after each response the confirmed rows
 * become synced at the server's sequences and the events the device never saw are adopted (`markSynced`). The first
 * rejected or transient outcome ends the run: a permanent rejection stalls, `claim-lost` orphans the pending rows,
 * anything else is retried later. When the run uploaded something, nothing is left pending and the match is over, the
 * claim is released. With no pending rows (orphans do not count) and no release owed it makes no request at all.
 */
export async function syncPendingEvents(deps: SyncDeps, matchId: string, options: SyncOptions = {}): Promise<SyncResult> {
  const { log } = deps;
  const id = matchId as Parameters<LocalEventLog["list"]>[0];
  const claim = await log.getClaim(matchId);
  if (claim !== null && claim.status === "lost") return { kind: "claim-lost", orphaned: false };

  let pending = await log.pendingRecords(id);
  if (pending.length === 0 && options.releaseOwed !== true) return { kind: "idle" };
  if (claim === null || claim.status !== "held") return { kind: "no-claim" };

  const fence: RecordingFence = { deviceId: claim.deviceId, epoch: claim.epoch };
  let pushed = 0;

  while (pending.length > 0) {
    const batch = pending.slice(0, MAX_SYNC_BATCH);
    const answer = await push(deps, matchId, batch.map(stripSequence), fence);
    if (!answer.ok) return { kind: "transient", reason: answer.reason, releaseOwed: false };

    const confirmed: ConfirmedEvent[] = [];
    let failure: WireOutcome | null = null;
    for (const outcome of answer.results) {
      if (outcome.status === "stored" || outcome.status === "already-present") confirmed.push({ eventId: outcome.eventId, sequence: outcome.sequence });
      else if (outcome.status !== "skipped" && failure === null) failure = outcome;
    }

    if (confirmed.length > 0) {
      const marked = await log.markSynced(id, confirmed, answer.log ?? [], deps.now());
      if (!marked.ok) return { kind: "transient", reason: "unavailable", releaseOwed: false };
      pushed += confirmed.length;
    }

    if (failure !== null) {
      if (failure.status === "transient") return { kind: "transient", reason: failure.reason, releaseOwed: false };
      if (failure.status === "rejected") {
        if (failure.reason === "claim-lost") return { kind: "claim-lost", orphaned: await handleClaimLost(log, matchId, deps.now()) };
        return { kind: "stalled", eventId: failure.eventId, reason: failure.reason, message: failure.message ?? "" };
      }
    }
    if (confirmed.length === 0) return { kind: "transient", reason: "unavailable", releaseOwed: false };

    pending = await log.pendingRecords(id);
  }

  return releaseIfDone(deps, matchId, claim, pushed);
}
