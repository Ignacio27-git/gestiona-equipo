import Dexie, { type DexieOptions, type Table } from "dexie";

import type { LocalEventLog, LocalRecord, SyncState } from "@/application/match/local-log";
import { sameEventContent, type MatchEvent, type RecordedEvent } from "@/domain/match";
import { err, ok } from "@/domain/shared/result";

/** What the browser stores for one event. The event is kept apart so its own fields never collide with the row's. */
interface EventRow {
  readonly matchId: string;
  readonly eventId: string;
  readonly sequence: number;
  readonly syncState: SyncState;
  /** When the server took the row. Reserved for the push of step 4.3: never indexed, because absent values are not indexed. */
  readonly syncedAt?: number;
  readonly event: MatchEvent;
}

/** The only database of the device. The name is a parameter so tests can keep logs apart. */
export const LOCAL_DATABASE_NAME = "ge-local";

const SCHEMA_V1 = "[matchId+eventId], &[matchId+sequence], syncState";

/** The browser pieces the adapter needs, injected so tests can run it on a fake IndexedDB. */
export interface IndexedDbEventLogOptions extends Required<Pick<DexieOptions, "indexedDB" | "IDBKeyRange">> {
  readonly name?: string;
}

export type IndexedDbEventLog = LocalEventLog & {
  /** Closes the connection; the next call opens it again. */
  close(): void;
};

class LocalEventDatabase extends Dexie {
  events!: Table<EventRow, [string, string]>;

  constructor({ indexedDB, IDBKeyRange, name = LOCAL_DATABASE_NAME }: IndexedDbEventLogOptions) {
    super(name, { indexedDB, IDBKeyRange });
    this.version(1).stores({ events: SCHEMA_V1 });
  }
}

const recorded = (row: EventRow): RecordedEvent => ({ ...structuredClone(row.event), sequence: row.sequence });

const localRecord = (row: EventRow): LocalRecord => ({ ...recorded(row), syncState: row.syncState });

const newRow = (matchId: string, event: MatchEvent, sequence: number, syncState: SyncState): EventRow => ({
  matchId,
  eventId: event.id,
  sequence,
  syncState,
  event: structuredClone(event),
});

/** The adopted event arrives with the server's sequence, which lives on the row and not inside the event. */
function adoptedRow(matchId: string, { sequence, ...event }: RecordedEvent): EventRow {
  return newRow(matchId, event as MatchEvent, sequence, "synced");
}

/**
 * `LocalEventLog` on IndexedDB through Dexie (D-12, D-49). Every read-modify-write runs inside one read-write
 * transaction, so concurrent appends cannot share or skip a sequence, and a duplicate is decided by reading, never by
 * catching a constraint error. Nothing is ever updated or deleted: rows only get added.
 */
export function createIndexedDbEventLog(options: IndexedDbEventLogOptions): IndexedDbEventLog {
  const db = new LocalEventDatabase(options);

  /** The rows of one match in sequence order. */
  const rowsOf = (matchId: string): Promise<EventRow[]> =>
    db.events
      .where("[matchId+sequence]")
      .between([matchId, Dexie.minKey], [matchId, Dexie.maxKey])
      .toArray();

  return {
    append: (matchId, event) =>
      db.transaction("rw", db.events, async () => {
        const hit = await db.events.get([matchId, event.id]);
        if (hit) {
          return sameEventContent(hit.event, event) ? ok(recorded(hit)) : err([{ field: "eventId" as const, code: "duplicate" as const, eventId: event.id }]);
        }
        const last = await db.events
          .where("[matchId+sequence]")
          .between([matchId, Dexie.minKey], [matchId, Dexie.maxKey])
          .last();
        const row = newRow(matchId, event, (last?.sequence ?? 0) + 1, "pending");
        await db.events.add(row);
        return ok(recorded(row));
      }),

    list: async (matchId) => (await rowsOf(matchId)).map(recorded),

    adopt: (matchId, plan) =>
      db.transaction("rw", db.events, async () => {
        const rows = await rowsOf(matchId);
        const adopted = plan(rows.map(localRecord)).map((event) => adoptedRow(matchId, event));
        await db.events.bulkAdd(adopted);
        return [...rows, ...adopted].toSorted((a, b) => a.sequence - b.sequence).map(recorded);
      }),

    close: () => db.close(),
  };
}
