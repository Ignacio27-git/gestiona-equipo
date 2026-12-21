// @vitest-environment node
import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";

import { describeEventStoreContract } from "@/application/match/event-store.contract";
import { describeLocalEventLogContract } from "@/application/match/local-log.contract";
import type { MatchEvent, MatchId } from "@/domain/match";
import { createIndexedDbEventLog } from "@/infrastructure/local-store";

const matchIds = ["match-1" as MatchId, "match-2" as MatchId] as const;
const DB_NAME = "ge-local";

/** A fresh fake IndexedDB per fixture: no state leaks between tests. */
const freshOptions = () => ({ indexedDB: new IDBFactory(), IDBKeyRange });

const tap = (n: number): MatchEvent => ({ id: `e${n}`, at: n * 1_000, type: "clock-paused" });

describeEventStoreContract("IndexedDB event log", async () => ({
  store: createIndexedDbEventLog(freshOptions()),
  matchIds,
  unknownMatchId: "unknown" as MatchId,
}));

describeLocalEventLogContract("IndexedDB event log", async () => ({ log: createIndexedDbEventLog(freshOptions()), matchIds }));

/** Reads the raw object store, so the tests see what is on disk and not what the adapter says. */
async function openRaw(indexedDB: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function request<T>(source: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    source.onsuccess = () => resolve(source.result);
    source.onerror = () => reject(source.error);
  });
}

describe("IndexedDB event log", () => {
  it("assigns the gapless sequence 1..N to concurrent appends (S4)", async () => {
    const log = createIndexedDbEventLog(freshOptions());
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => log.append(matchIds[0], tap(i + 1))));
    const sequences = results.map((result) => (result.ok ? result.value.sequence : -1));
    expect([...sequences].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const listed = await log.list(matchIds[0]);
    expect(listed.map((event) => event.sequence)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(listed.map((event) => event.id)).toEqual(Array.from({ length: 10 }, (_, i) => `e${i + 1}`));
  });

  it("does not repeat a sequence when the same event is appended concurrently", async () => {
    const log = createIndexedDbEventLog(freshOptions());
    const event = tap(1);
    const results = await Promise.all([log.append(matchIds[0], event), log.append(matchIds[0], { ...event }), log.append(matchIds[0], tap(2))]);
    expect(results.every((result) => result.ok)).toBe(true);
    expect((await log.list(matchIds[0])).map((e) => [e.id, e.sequence])).toEqual([
      ["e1", 1],
      ["e2", 2],
    ]);
  });

  it("numbers each match from 1 on its own (S5)", async () => {
    const log = createIndexedDbEventLog(freshOptions());
    await log.append(matchIds[0], tap(1));
    await log.append(matchIds[0], tap(2));
    const other = await log.append(matchIds[1], tap(1));
    expect(other).toEqual({ ok: true, value: { ...tap(1), sequence: 1 } });
  });

  it("stores a new record as pending, with no syncedAt (S6) and only the two documented secondary indexes", async () => {
    const options = freshOptions();
    const log = createIndexedDbEventLog(options);
    await log.append(matchIds[0], tap(1));
    log.close();

    const raw = await openRaw(options.indexedDB);
    const tx = raw.transaction("events", "readonly");
    const store = tx.objectStore("events");
    const rows = await request(store.getAll());
    expect(rows).toEqual([{ matchId: "match-1", eventId: "e1", sequence: 1, syncState: "pending", event: tap(1) }]);
    expect([...store.indexNames].sort()).toEqual(["[matchId+sequence]", "syncState"]);
    expect(store.keyPath).toEqual(["matchId", "eventId"]);
    raw.close();
  });

  it("enforces a unique sequence per match at the database level", async () => {
    const options = freshOptions();
    const log = createIndexedDbEventLog(options);
    await log.append(matchIds[0], tap(1));
    log.close();
    const raw = await openRaw(options.indexedDB);
    const store = raw.transaction("events", "readonly").objectStore("events");
    expect(store.index("[matchId+sequence]").unique).toBe(true);
    raw.close();
  });

  it("keeps the events after the log is closed and opened again (S8)", async () => {
    const options = freshOptions();
    const first = createIndexedDbEventLog(options);
    await first.append(matchIds[0], tap(1));
    await first.append(matchIds[0], tap(2));
    first.close();

    const reopened = createIndexedDbEventLog(options);
    expect(await reopened.list(matchIds[0])).toEqual([
      { ...tap(1), sequence: 1 },
      { ...tap(2), sequence: 2 },
    ]);
    const next = await reopened.append(matchIds[0], tap(3));
    expect(next).toEqual({ ok: true, value: { ...tap(3), sequence: 3 } });
  });

  it("uses the database name it is given, so two logs never share rows", async () => {
    const options = freshOptions();
    const mine = createIndexedDbEventLog({ ...options, name: "a" });
    const other = createIndexedDbEventLog({ ...options, name: "b" });
    await mine.append(matchIds[0], tap(1));
    expect(await other.list(matchIds[0])).toEqual([]);
  });

  it("hands out copies of what it stores (S2)", async () => {
    const log = createIndexedDbEventLog(freshOptions());
    await log.append(matchIds[0], { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: [] });
    const [first] = await log.list(matchIds[0]);
    if (first?.type !== "lineup-set") throw new Error("fixture");
    (first.starters as string[]).push("intruder");
    const [again] = await log.list(matchIds[0]);
    expect(again).toMatchObject({ starters: ["a"] });
  });

  describe("schema v2 (LES-9)", () => {
    /** A database exactly as step 4.2 left it: version 1, only the events store. */
    async function writeV1(options: ReturnType<typeof freshOptions>): Promise<void> {
      const v1 = new Dexie(DB_NAME, options);
      v1.version(1).stores({ events: "[matchId+eventId], &[matchId+sequence], syncState" });
      await v1.table("events").bulkAdd([
        { matchId: "match-1", eventId: "s1", sequence: 1, syncState: "synced", event: tap(1) },
        { matchId: "match-1", eventId: "p2", sequence: 2, syncState: "pending", event: tap(2) },
        { matchId: "match-1", eventId: "p3", sequence: 3, syncState: "pending", event: tap(3) },
      ]);
      v1.close();
    }

    it("keeps the synced and pending rows of a v1 database, and the pending ones are not orphans (S62)", async () => {
      const options = freshOptions();
      await writeV1(options);
      const log = createIndexedDbEventLog(options);
      expect((await log.list(matchIds[0])).map((event) => [event.id, event.sequence])).toEqual([
        ["e1", 1],
        ["e2", 2],
        ["e3", 3],
      ]);
      expect((await log.pendingRecords(matchIds[0])).map((event) => event.sequence)).toEqual([2, 3]);
      expect(await log.orphanCount(matchIds[0])).toBe(0);
      expect(await log.getClaim(matchIds[0])).toBeNull();
      expect(await log.append(matchIds[0], tap(4))).toEqual({ ok: true, value: { ...tap(4), sequence: 4 } });
    });

    it("adds exactly the device, claims and orphans stores next to events", async () => {
      const options = freshOptions();
      await writeV1(options);
      const log = createIndexedDbEventLog(options);
      await log.getOrCreateDeviceId();
      log.close();
      const raw = await openRaw(options.indexedDB);
      expect([...raw.objectStoreNames].sort()).toEqual(["claims", "device", "events", "orphans"]);
      const orphans = raw.transaction("orphans", "readonly").objectStore("orphans");
      expect(orphans.keyPath).toEqual(["matchId", "eventId"]);
      expect([...orphans.indexNames]).toEqual(["matchId"]);
      expect(raw.transaction("claims", "readonly").objectStore("claims").keyPath).toBe("matchId");
      raw.close();
    });

    it("keeps the orphans after the database is closed and opened again (S63.1)", async () => {
      const options = freshOptions();
      const first = createIndexedDbEventLog(options);
      await first.append(matchIds[0], tap(1));
      await first.orphanPending(matchIds[0], 2, 7_000);
      first.close();
      const reopened = createIndexedDbEventLog(options);
      expect(await reopened.listOrphans(matchIds[0])).toEqual([
        { matchId: "match-1", eventId: "e1", epoch: 2, event: tap(1), localSequence: 1, orphanedAt: 7_000 },
      ]);
      expect(await reopened.list(matchIds[0])).toEqual([]);
    });

    it("keeps the device id and the claims across a reopen (S33)", async () => {
      const options = freshOptions();
      const first = createIndexedDbEventLog(options);
      const deviceId = await first.getOrCreateDeviceId();
      await first.setClaim({ matchId: "match-1", deviceId, epoch: 4, status: "held", claimedAt: 3_000 });
      first.close();
      const reopened = createIndexedDbEventLog(options);
      expect(await reopened.getOrCreateDeviceId()).toBe(deviceId);
      expect((await reopened.getClaim("match-1"))?.epoch).toBe(4);
    });

    it("stores the sync time of a confirmed row without indexing it", async () => {
      const options = freshOptions();
      const log = createIndexedDbEventLog(options);
      await log.append(matchIds[0], tap(1));
      await log.markSynced(matchIds[0], [{ eventId: "e1", sequence: 1 }], [{ ...tap(1), sequence: 1 }], 9_000);
      log.close();
      const raw = await openRaw(options.indexedDB);
      const store = raw.transaction("events", "readonly").objectStore("events");
      expect(await request(store.getAll())).toEqual([
        { matchId: "match-1", eventId: "e1", sequence: 1, syncState: "synced", syncedAt: 9_000, event: tap(1) },
      ]);
      expect([...store.indexNames].sort()).toEqual(["[matchId+sequence]", "syncState"]);
      raw.close();
    });

    it("gives two devices-in-one-database a single device id even when opened concurrently", async () => {
      const options = freshOptions();
      const a = createIndexedDbEventLog(options);
      const b = createIndexedDbEventLog(options);
      const ids = await Promise.all([a.getOrCreateDeviceId(), b.getOrCreateDeviceId()]);
      expect(ids[0]).toBe(ids[1]);
    });
  });
});
