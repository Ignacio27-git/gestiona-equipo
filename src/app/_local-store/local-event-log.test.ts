// @vitest-environment node
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MatchEvent, MatchId } from "@/domain/match";

const MATCH = "match-1" as MatchId;
const pause: MatchEvent = { id: "e1", at: 1_000, type: "clock-paused" };

/** A fresh copy of the module: its memoized promises start empty, as on a new page load. */
async function freshModule() {
  vi.resetModules();
  return import("./local-event-log");
}

function stubIndexedDb(factory: IDBFactory = new IDBFactory()): IDBFactory {
  vi.stubGlobal("indexedDB", factory);
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  return factory;
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("@/infrastructure/local-store");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("@/infrastructure/local-store");
});

describe("openLocalEventLog without IndexedDB (S7, PD2)", () => {
  it("imports without touching indexedDB and without loading the adapter", async () => {
    const touched = vi.fn();
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, get: () => (touched(), undefined) });
    const adapter = vi.fn(() => ({ createIndexedDbEventLog: vi.fn() }));
    vi.doMock("@/infrastructure/local-store", adapter);

    await freshModule();

    expect(touched).not.toHaveBeenCalled();
    expect(adapter).not.toHaveBeenCalled();
    Reflect.deleteProperty(globalThis, "indexedDB");
  });

  it("falls back to a log that works in memory and says nothing is saved on the device", async () => {
    const { openLocalEventLog } = await freshModule();
    const opened = await openLocalEventLog();

    expect(opened.durable).toBe(false);
    await opened.log.append(MATCH, pause);
    expect(await opened.log.list(MATCH)).toEqual([{ ...pause, sequence: 1 }]);
  });

  it("keeps the same fallback log for the whole page life, so a remount sees what was recorded", async () => {
    const { openLocalEventLog } = await freshModule();
    const first = await openLocalEventLog();
    await first.log.append(MATCH, pause);

    const second = await openLocalEventLog();
    expect(second).toBe(first);
    expect(await second.log.list(MATCH)).toHaveLength(1);
  });

  it("preloading does nothing and does not throw", async () => {
    const adapter = vi.fn(() => ({ createIndexedDbEventLog: vi.fn() }));
    vi.doMock("@/infrastructure/local-store", adapter);
    const { preloadLocalStore } = await freshModule();

    expect(() => preloadLocalStore()).not.toThrow();
    await Promise.resolve();
    expect(adapter).not.toHaveBeenCalled();
  });
});

describe("openLocalEventLog with IndexedDB", () => {
  it("opens a durable log on the browser's IndexedDB", async () => {
    stubIndexedDb();
    const { openLocalEventLog } = await freshModule();
    const opened = await openLocalEventLog();

    expect(opened.durable).toBe(true);
    await opened.log.append(MATCH, pause);
    expect(await opened.log.list(MATCH)).toEqual([{ ...pause, sequence: 1 }]);
  });

  it("keeps what was recorded across a page reload", async () => {
    const factory = stubIndexedDb();
    const before = await (await freshModule()).openLocalEventLog();
    await before.log.append(MATCH, pause);

    const after = await (await freshModule()).openLocalEventLog();
    expect(after.durable).toBe(true);
    expect(await after.log.list(MATCH)).toEqual([{ ...pause, sequence: 1 }]);
    expect(factory).toBeInstanceOf(IDBFactory);
  });

  it("loads the adapter once, however many times it is preloaded and opened", async () => {
    stubIndexedDb();
    const real = await vi.importActual<typeof import("@/infrastructure/local-store")>("@/infrastructure/local-store");
    const adapter = vi.fn(() => real);
    vi.doMock("@/infrastructure/local-store", adapter);
    const { openLocalEventLog, preloadLocalStore } = await freshModule();

    preloadLocalStore();
    const [a, b] = await Promise.all([openLocalEventLog(), openLocalEventLog()]);
    preloadLocalStore();

    expect(a).toBe(b);
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it("falls back to memory with the warning flag when the database cannot be opened", async () => {
    stubIndexedDb();
    vi.doMock("@/infrastructure/local-store", () => ({
      createIndexedDbEventLog: () => ({ list: () => Promise.reject(new Error("blocked")) }),
    }));
    const { openLocalEventLog } = await freshModule();

    const opened = await openLocalEventLog();
    expect(opened.durable).toBe(false);
    await opened.log.append(MATCH, pause);
    expect(await opened.log.list(MATCH)).toEqual([{ ...pause, sequence: 1 }]);
  });

  it("falls back to memory with the warning flag when the adapter chunk cannot be loaded", async () => {
    stubIndexedDb();
    vi.doMock("@/infrastructure/local-store", () => {
      throw new Error("chunk failed");
    });
    const { openLocalEventLog } = await freshModule();

    const opened = await openLocalEventLog();
    expect(opened.durable).toBe(false);
    expect(await opened.log.list(MATCH)).toEqual([]);
  });

  it("preloading swallows a failed load", async () => {
    stubIndexedDb();
    vi.doMock("@/infrastructure/local-store", () => {
      throw new Error("chunk failed");
    });
    const { preloadLocalStore } = await freshModule();
    expect(() => preloadLocalStore()).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
