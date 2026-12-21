import type { RecordedEvent } from "@/domain/match";
import type { MatchId } from "@/domain/match";

import type { MatchEventStore } from "./event-store";

/**
 * Whether the server already has an event. Every event recorded on the device starts `pending`; a row copied from
 * the server is `synced`. Step 4.2 never changes a row afterwards: moving `pending` to `synced` is the push of 4.3.
 */
export type SyncState = "pending" | "synced";

/** A stored event as the device keeps it: the recorded event plus its sync marker. */
export type LocalRecord = RecordedEvent & { readonly syncState: SyncState };

/**
 * What a seeding plan decides: given the local rows of the match, the server events to copy into the local log. It
 * runs inside the adapter's single transaction, so it must be synchronous and free of side effects.
 */
export type SeedPlan = (local: readonly LocalRecord[]) => readonly RecordedEvent[];

/**
 * The browser's copy of the match log (D-12, D-49): the append-only {@link MatchEventStore} plus the one write the
 * server log needs to seed it. `adopt` keeps the server's sequences and stores the rows as `synced`.
 */
export interface LocalEventLog extends MatchEventStore {
  /**
   * Runs `plan` against the match's local rows and stores the events it returns, atomically: either all are adopted
   * or none (a plan that throws adopts nothing). Resolves with the match's whole log in sequence order afterwards.
   */
  adopt(matchId: MatchId, plan: SeedPlan): Promise<readonly RecordedEvent[]>;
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
