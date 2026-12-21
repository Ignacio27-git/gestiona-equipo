import type { MatchEvent, MatchId, RecordedEvent } from "@/domain/match";
import { err, ok, type Result } from "@/domain/shared/result";

import type { MatchEventStore } from "./event-store";
import type { ClaimLedger } from "./recording-claim";

/**
 * Whether the server already has an event. Every event recorded on the device starts `pending`; a row copied from
 * the server is `synced`. A row only becomes `synced` through `markSynced`, the end of a successful push (LES-4).
 */
export type SyncState = "pending" | "synced";

/** A stored event as the device keeps it: the recorded event plus its sync marker. */
export type LocalRecord = RecordedEvent & { readonly syncState: SyncState };

/**
 * What a seeding plan decides: given the local rows of the match, the server events to copy into the local log. It
 * runs inside the adapter's single transaction, so it must be synchronous and free of side effects.
 */
export type SeedPlan = (local: readonly LocalRecord[]) => readonly RecordedEvent[];

/** The server confirming one pushed event: its id and the sequence the server stored it at. */
export interface ConfirmedEvent {
  readonly eventId: string;
  readonly sequence: number;
}

/** A confirmed sequence is already held by a different synced event: the local log and the server disagree (S61.1). */
export interface SequenceCollision {
  readonly code: "sequence-collision";
  readonly eventId: string;
  readonly sequence: number;
}

/**
 * A pending row recorded under an epoch the device lost (MRC-5). It lives apart from the upload queue, keeps its
 * original content and epoch, and is never uploaded: only the `/entrar` purge deletes it (PD-7).
 */
export interface OrphanRecord {
  readonly matchId: string;
  readonly eventId: string;
  /** The claim epoch under which the row was recorded. */
  readonly epoch: number;
  readonly event: MatchEvent;
  /** The sequence the row had in the local log when it was orphaned. */
  readonly localSequence: number;
  /** The instant the device found out it lost the claim. */
  readonly orphanedAt: number;
}

/** Why a discard was refused (ES-4.1): only the stalled head, a pending row, may go. */
export interface DiscardRefusal {
  readonly code: "not-head" | "not-pending" | "orphan" | "unknown";
}

/** What a purge of matches without pending rows removed. */
export interface PurgeSummary {
  readonly matchIds: readonly string[];
  /** The orphans deleted together with those matches (PD-7). */
  readonly orphans: number;
}

/** The device's random id (MRC-1): created once, reused on every reload. */
export interface DeviceStore {
  getOrCreateDeviceId(): Promise<string>;
}

/**
 * The browser's copy of the match log (D-12, D-49): the append-only {@link MatchEventStore} plus what the sync needs.
 * `adopt` keeps the server's sequences and stores rows as `synced`; `markSynced` ends a push; `orphanPending` and the
 * claims implement the fencing bookkeeping (MRC-5); the purges and `discardRejected` are the only deletions (LES-6).
 */
export interface LocalEventLog extends MatchEventStore, ClaimLedger, DeviceStore {
  /**
   * Runs `plan` against the match's local rows and stores the events it returns, atomically: either all are adopted
   * or none (a plan that throws adopts nothing). Resolves with the match's whole log in sequence order afterwards.
   */
  adopt(matchId: MatchId, plan: SeedPlan): Promise<readonly RecordedEvent[]>;

  /**
   * Ends a push (LES-8), in one read-write transaction: the confirmed rows become `synced` at the server's
   * sequences (stamped `syncedAt`), server events unknown locally are adopted, and the rows still pending are
   * renumbered contiguously after the highest synced sequence in their original order. Idempotent. A confirmed
   * sequence held by a different synced event is an error value and nothing is written. Resolves with the match's
   * whole log in sequence order.
   */
  markSynced(
    matchId: MatchId,
    confirmed: readonly ConfirmedEvent[],
    serverLog: readonly RecordedEvent[],
    syncedAt: number,
  ): Promise<Result<readonly RecordedEvent[], SequenceCollision>>;

  /** The match's pending rows in ascending sequence: the upload queue. Orphans are never part of it. */
  pendingRecords(matchId: MatchId): Promise<readonly RecordedEvent[]>;
  /** Pending rows of one match, or of every match when none is given. Orphans are excluded. */
  pendingCount(matchId?: MatchId): Promise<number>;
  /** True when the match has no pending row. */
  isFullySynced(matchId: MatchId): Promise<boolean>;
  /** The matches with at least one pending row, with how many (S64.3). */
  listMatchesWithPending(): Promise<readonly { readonly matchId: string; readonly pending: number }[]>;

  /**
   * Deletes the stalled head of the queue, a pending row that never reached the server, and renumbers the later
   * pending rows contiguously (ES-4.1). Refuses any other row, in one transaction.
   */
  discardRejected(matchId: MatchId, eventId: string): Promise<Result<void, DiscardRefusal>>;

  /** The match's orphans in the order they were recorded. */
  listOrphans(matchId: MatchId): Promise<readonly OrphanRecord[]>;
  /** Orphans of one match, or of every match when none is given. */
  orphanCount(matchId?: MatchId): Promise<number>;
  /** Every match that has orphans, with how many. */
  orphanCounts(): Promise<readonly { readonly matchId: string; readonly orphans: number }[]>;

  /**
   * The /directo mount purge (ES-10): deletes the events of every match other than `exceptMatchId` whose local claim
   * is `released` and that has no pending row. Never deletes a pending row, an orphan or the claim. Resolves with the
   * matches it emptied.
   */
  purgeSettledMatches(exceptMatchId: MatchId): Promise<readonly string[]>;
  /**
   * The /entrar purge (ES-11.1): deletes the events, orphans and claim of every match with zero pending rows. A match
   * with a pending row is kept whole. Resolves with the purged matches and how many orphans went with them.
   */
  purgeMatchesWithoutPending(): Promise<PurgeSummary>;
}

const bySequence = (a: RecordedEvent, b: RecordedEvent): number => a.sequence - b.sequence;

/**
 * The seeding rule (LC3, PD1). The device log is authoritative, so the server snapshot only fills the gaps:
 * - an empty local log takes every server event;
 * - a local log made only of `synced` rows (nothing recorded here yet) also takes the server events after its last
 *   sequence, which picks up a lineup set again on the server;
 * - any `pending` row means the device holds the truth: nothing is adopted. Known gap: such a pending
 *   pre-kickoff event wins over a later server lineup.
 */
export function planSeed(local: readonly LocalRecord[], server: readonly RecordedEvent[]): RecordedEvent[] {
  if (local.some((record) => record.syncState === "pending")) return [];
  const known = new Set(local.map((record) => record.id));
  const lastLocal = local.reduce((max, record) => Math.max(max, record.sequence), 0);
  return server
    .filter((event) => event.sequence > lastLocal && !known.has(event.id))
    .toSorted(bySequence);
}

/** What a planner decided for one match: its whole local log afterwards, and the rows that just became `synced`. */
export interface RowPlan {
  readonly rows: readonly LocalRecord[];
  /** Ids of the rows the server just took (confirmed or adopted): the adapter stamps them with the sync time. */
  readonly stamped: ReadonlySet<string>;
}

/**
 * The markSynced rule (LES-8, ES-7, ES-8) as a pure plan, shared by every adapter so they cannot disagree:
 * confirmed rows become `synced` at the server's sequence; server events unknown locally are adopted `synced`; the
 * rows still pending keep their order and are renumbered right after the highest synced sequence. A sequence a
 * confirmed or adopted event wants but another synced event holds is a collision: no plan, nothing to write.
 */
export function planMarkSynced(
  local: readonly LocalRecord[],
  confirmed: readonly ConfirmedEvent[],
  serverLog: readonly RecordedEvent[],
): Result<RowPlan, SequenceCollision> {
  const sequenceOf = new Map(confirmed.map((entry) => [entry.eventId, entry.sequence]));
  const stamped = new Set<string>();
  const synced: LocalRecord[] = [];
  const pending: LocalRecord[] = [];
  for (const row of local.toSorted(bySequence)) {
    const sequence = sequenceOf.get(row.id);
    if (sequence !== undefined) {
      if (row.syncState === "pending" || row.sequence !== sequence) stamped.add(row.id);
      synced.push({ ...row, sequence, syncState: "synced" });
    } else if (row.syncState === "synced") {
      synced.push(row);
    } else {
      pending.push(row);
    }
  }

  const holder = new Map<number, string>();
  const claim = (id: string, sequence: number): SequenceCollision | null => {
    const held = holder.get(sequence);
    if (held !== undefined && held !== id) return { code: "sequence-collision", eventId: id, sequence };
    holder.set(sequence, id);
    return null;
  };
  // Rows the server did not just confirm hold their sequence first; then each confirmation and adoption must fit.
  for (const row of synced) if (!sequenceOf.has(row.id)) holder.set(row.sequence, row.id);
  for (const row of synced) {
    const collision = sequenceOf.has(row.id) ? claim(row.id, row.sequence) : null;
    if (collision !== null) return err(collision);
  }

  const known = new Set(local.map((row) => row.id));
  for (const event of serverLog.toSorted(bySequence)) {
    if (known.has(event.id)) continue;
    const collision = claim(event.id, event.sequence);
    if (collision !== null) return err(collision);
    known.add(event.id);
    stamped.add(event.id);
    synced.push({ ...structuredClone(event), syncState: "synced" });
  }

  const top = synced.reduce((max, row) => Math.max(max, row.sequence), 0);
  const renumbered = pending.map((row, index): LocalRecord => ({ ...row, sequence: top + index + 1 }));
  return ok({ rows: [...synced, ...renumbered].toSorted(bySequence), stamped });
}

/**
 * The discard rule (ES-4.1, PD-5) as a pure plan: only the head of the pending queue goes, and the pending rows after
 * it move down to close the gap. A synced row, an orphan (`orphanIds`), a pending row that is not the head and an
 * unknown id are refused.
 */
export function planDiscard(
  local: readonly LocalRecord[],
  eventId: string,
  orphanIds: ReadonlySet<string>,
): Result<readonly LocalRecord[], DiscardRefusal> {
  const rows = local.toSorted(bySequence);
  const target = rows.find((row) => row.id === eventId);
  if (target === undefined) return err({ code: orphanIds.has(eventId) ? "orphan" : "unknown" });
  if (target.syncState !== "pending") return err({ code: "not-pending" });
  const head = rows.find((row) => row.syncState === "pending");
  if (head?.id !== eventId) return err({ code: "not-head" });
  const kept = rows.filter((row) => row.id !== eventId);
  let next = target.sequence;
  return ok(kept.map((row) => (row.syncState === "pending" ? { ...row, sequence: next++ } : row)));
}
