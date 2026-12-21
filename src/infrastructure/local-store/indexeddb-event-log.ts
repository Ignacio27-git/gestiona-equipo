import Dexie, { type DexieOptions, type Table } from "dexie";

import {
  planDiscard,
  planMarkSynced,
  type LocalEventLog,
  type LocalRecord,
  type OrphanRecord,
  type SyncState,
} from "@/application/match/local-log";
import type { LocalClaim } from "@/application/match/recording-claim";
import { sameEventContent, type MatchEvent, type RecordedEvent } from "@/domain/match";
import { err, ok } from "@/domain/shared/result";

/** What the browser stores for one event. The event is kept apart so its own fields never collide with the row's. */
interface EventRow {
  readonly matchId: string;
  readonly eventId: string;
  readonly sequence: number;
  readonly syncState: SyncState;
  /** When the server took the row (set by `markSynced`): never indexed, because absent values are not indexed. */
  readonly syncedAt?: number;
  readonly event: MatchEvent;
}

/** The only database of the device. The name is a parameter so tests can keep logs apart. */
export const LOCAL_DATABASE_NAME = "ge-local";

const SCHEMA_V1 = "[matchId+eventId], &[matchId+sequence], syncState";

/** The one row of the `device` store: the device's random id (MRC-1). */
const DEVICE_KEY = "id";

interface DeviceRow {
  readonly key: typeof DEVICE_KEY;
  readonly deviceId: string;
}

/** The browser pieces the adapter needs, injected so tests can run it on a fake IndexedDB. */
export interface IndexedDbEventLogOptions extends Required<Pick<DexieOptions, "indexedDB" | "IDBKeyRange">> {
  readonly name?: string;
  /** Makes the device id; injected so tests are deterministic. Defaults to `crypto.randomUUID`. */
  readonly newDeviceId?: () => string;
}

export type IndexedDbEventLog = LocalEventLog & {
  /** Closes the connection; the next call opens it again. */
  close(): void;
};

class LocalEventDatabase extends Dexie {
  events!: Table<EventRow, [string, string]>;
  device!: Table<DeviceRow, string>;
  claims!: Table<LocalClaim, string>;
  orphans!: Table<OrphanRecord, [string, string]>;

  constructor({ indexedDB, IDBKeyRange, name = LOCAL_DATABASE_NAME }: Pick<IndexedDbEventLogOptions, "indexedDB" | "IDBKeyRange" | "name">) {
    super(name, { indexedDB, IDBKeyRange });
    this.version(1).stores({ events: SCHEMA_V1 });
    // v2 is additive (LES-9): three new stores, `events` untouched, so no upgrade function and no row is rewritten.
    this.version(2).stores({
      events: SCHEMA_V1,
      device: "key",
      claims: "matchId",
      orphans: "[matchId+eventId], matchId",
    });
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
 * catching a constraint error. Rows are only ever added, except by the four operations the spec allows to delete
 * (LES-6): `markSynced` (rewrites its own rows), `discardRejected`, and the two purges. Orphans are moved, never lost.
 */
export function createIndexedDbEventLog(options: IndexedDbEventLogOptions): IndexedDbEventLog {
  const db = new LocalEventDatabase(options);
  const newDeviceId = options.newDeviceId ?? (() => crypto.randomUUID());

  /** The rows of one match in sequence order. */
  const rowsOf = (matchId: string): Promise<EventRow[]> =>
    db.events
      .where("[matchId+sequence]")
      .between([matchId, Dexie.minKey], [matchId, Dexie.maxKey])
      .toArray();

  const pendingRows = async (matchId: string): Promise<EventRow[]> => (await rowsOf(matchId)).filter((row) => row.syncState === "pending");

  const orphansOf = async (matchId: string): Promise<OrphanRecord[]> =>
    (await db.orphans.where("matchId").equals(matchId).toArray())
      .toSorted((a, b) => a.localSequence - b.localSequence || a.orphanedAt - b.orphanedAt)
      .map((orphan) => structuredClone(orphan));

  /**
   * Writes a planned log over the stored one inside the caller's transaction: rows the plan changed or dropped are
   * deleted first, then the changed and new ones are added, so the unique sequence index never sees a clash. Rows
   * the plan did not touch stay as they are, `syncedAt` included.
   */
  const replaceRows = async (
    matchId: string,
    stored: readonly EventRow[],
    planned: readonly LocalRecord[],
    stamped: ReadonlySet<string>,
    syncedAt: number,
  ): Promise<void> => {
    const before = new Map(stored.map((row) => [row.eventId, row]));
    const unchanged = (record: LocalRecord): boolean => {
      const row = before.get(record.id);
      return row !== undefined && row.sequence === record.sequence && row.syncState === record.syncState && !stamped.has(record.id);
    };
    const keep = new Set(planned.filter(unchanged).map((record) => record.id));
    await db.events.bulkDelete(stored.filter((row) => !keep.has(row.eventId)).map((row): [string, string] => [matchId, row.eventId]));
    const added = planned.filter((record) => !keep.has(record.id)).map((record): EventRow => {
      const { sequence, syncState, ...event } = record;
      const base = newRow(matchId, event as MatchEvent, sequence, syncState);
      const syncedAtOf = stamped.has(record.id) ? syncedAt : before.get(record.id)?.syncedAt;
      return syncedAtOf === undefined || syncState === "pending" ? base : { ...base, syncedAt: syncedAtOf };
    });
    await db.events.bulkAdd(added);
  };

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

    markSynced: (matchId, confirmed, serverLog, syncedAt) =>
      db.transaction("rw", db.events, async () => {
        const rows = await rowsOf(matchId);
        const planned = planMarkSynced(rows.map(localRecord), confirmed, serverLog);
        if (!planned.ok) return planned;
        await replaceRows(matchId, rows, planned.value.rows, planned.value.stamped, syncedAt);
        return ok(planned.value.rows.map(({ syncState, ...event }) => (void syncState, event)));
      }),

    pendingRecords: async (matchId) => (await pendingRows(matchId)).map(recorded),
    pendingCount: (matchId) =>
      matchId === undefined ? db.events.where("syncState").equals("pending").count() : db.events.where("[matchId+sequence]").between([matchId, Dexie.minKey], [matchId, Dexie.maxKey]).filter((row) => row.syncState === "pending").count(),
    isFullySynced: async (matchId) => (await pendingRows(matchId)).length === 0,
    listMatchesWithPending: async () => {
      const counts = new Map<string, number>();
      for (const row of await db.events.where("syncState").equals("pending").toArray()) {
        counts.set(row.matchId, (counts.get(row.matchId) ?? 0) + 1);
      }
      return [...counts].map(([matchId, pending]) => ({ matchId, pending }));
    },

    discardRejected: (matchId, eventId) =>
      db.transaction("rw", db.events, db.orphans, async () => {
        const rows = await rowsOf(matchId);
        const orphanIds = new Set((await db.orphans.where("matchId").equals(matchId).toArray()).map((orphan) => orphan.eventId));
        const planned = planDiscard(rows.map(localRecord), eventId, orphanIds);
        if (!planned.ok) return planned;
        await replaceRows(matchId, rows, planned.value, new Set(), 0);
        return ok(undefined);
      }),

    listOrphans: async (matchId) => orphansOf(matchId),
    orphanCount: (matchId) => (matchId === undefined ? db.orphans.count() : db.orphans.where("matchId").equals(matchId).count()),
    orphanCounts: async () => {
      const counts = new Map<string, number>();
      for (const orphan of await db.orphans.toArray()) counts.set(orphan.matchId, (counts.get(orphan.matchId) ?? 0) + 1);
      return [...counts].map(([matchId, orphans]) => ({ matchId, orphans }));
    },
    orphanPending: (matchId, epoch, orphanedAt) =>
      db.transaction("rw", db.events, db.orphans, async () => {
        const pending = await pendingRows(matchId);
        if (pending.length === 0) return;
        await db.orphans.bulkPut(
          pending.map((row) => ({ matchId, eventId: row.eventId, epoch, event: structuredClone(row.event), localSequence: row.sequence, orphanedAt })),
        );
        await db.events.bulkDelete(pending.map((row): [string, string] => [matchId, row.eventId]));
      }),

    getClaim: async (matchId) => (await db.claims.get(matchId)) ?? null,
    setClaim: async (claim) => {
      await db.claims.put({ ...claim });
    },
    getOrCreateDeviceId: () =>
      db.transaction("rw", db.device, async () => {
        const existing = await db.device.get(DEVICE_KEY);
        if (existing) return existing.deviceId;
        const deviceId = newDeviceId();
        await db.device.add({ key: DEVICE_KEY, deviceId });
        return deviceId;
      }),

    purgeSettledMatches: (exceptMatchId) =>
      db.transaction("rw", db.events, db.claims, async () => {
        const purged: string[] = [];
        for (const claim of await db.claims.where("matchId").notEqual(exceptMatchId).toArray()) {
          if (claim.status !== "released") continue;
          const rows = await rowsOf(claim.matchId);
          if (rows.length === 0 || rows.some((row) => row.syncState === "pending")) continue;
          await db.events.bulkDelete(rows.map((row): [string, string] => [row.matchId, row.eventId]));
          purged.push(claim.matchId);
        }
        return purged;
      }),
    purgeMatchesWithoutPending: () =>
      db.transaction("rw", db.events, db.orphans, db.claims, async () => {
        const pending = new Set((await db.events.where("syncState").equals("pending").toArray()).map((row) => row.matchId));
        const everyMatch = new Set([
          ...(await db.events.toCollection().primaryKeys()).map(([matchId]) => matchId),
          ...(await db.orphans.toCollection().primaryKeys()).map(([matchId]) => matchId),
          ...(await db.claims.toCollection().primaryKeys()),
        ]);
        const matchIds = [...everyMatch].filter((matchId) => !pending.has(matchId));
        let orphans = 0;
        for (const matchId of matchIds) {
          orphans += await db.orphans.where("matchId").equals(matchId).delete();
          await db.events.where("[matchId+sequence]").between([matchId, Dexie.minKey], [matchId, Dexie.maxKey]).delete();
          await db.claims.delete(matchId);
        }
        return { matchIds, orphans };
      }),

    close: () => db.close(),
  };
}
