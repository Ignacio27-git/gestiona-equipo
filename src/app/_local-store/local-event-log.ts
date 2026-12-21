import type { LocalEventLog } from "@/application/match/local-log";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { IndexedDbEventLogOptions } from "@/infrastructure/local-store";

/**
 * The log the console records into, with whether it survives a reload. `durable: false` means the device could not
 * open IndexedDB (private mode, storage blocked, no support): the match still runs, from memory, and the console must
 * say permanently that nothing is saved on this device (PD2, D-49).
 */
export interface OpenedLocalLog {
  readonly log: LocalEventLog;
  readonly durable: boolean;
}

type Adapter = typeof import("@/infrastructure/local-store");

/** A match id that never exists: reading it proves the database opens, whatever the stores hold. */
const PROBE_MATCH = "open-probe";

let adapter: Promise<Adapter> | null = null;
let opened: Promise<OpenedLocalLog> | null = null;

/** IndexedDB exists only in the browser: on the server (and in old browsers) it is simply absent. */
function browserDatabase(): Pick<IndexedDbEventLogOptions, "indexedDB" | "IDBKeyRange"> | null {
  if (typeof indexedDB === "undefined" || typeof IDBKeyRange === "undefined") return null;
  return { indexedDB, IDBKeyRange };
}

/**
 * Loads the adapter chunk once. Dexie is imported on demand and never while rendering: it is not evaluated on the
 * server, and an offline reload finds the chunk cached by the warm-up (D-48, D-49).
 */
function loadAdapter(): Promise<Adapter> {
  adapter ??= import("@/infrastructure/local-store");
  return adapter;
}

async function openDurable(): Promise<OpenedLocalLog | null> {
  const database = browserDatabase();
  if (database === null) return null;
  try {
    const { createIndexedDbEventLog } = await loadAdapter();
    const log = createIndexedDbEventLog(database);
    await log.list(PROBE_MATCH);
    return { log, durable: true };
  } catch {
    return null;
  }
}

/**
 * Opens the device's log once per page life and hands the same one to every caller, so a remount of the console sees
 * what was recorded. Without a usable IndexedDB it answers with a volatile log and `durable: false` (PD2). Call it
 * from effects only: importing this module has no side effect.
 */
export function openLocalEventLog(): Promise<OpenedLocalLog> {
  opened ??= openDurable().then((durable) => durable ?? { log: createVolatileLocalEventLog(), durable: false });
  return opened;
}

/**
 * Starts loading the adapter chunk so the service worker stores it: without this, a console opened offline before any
 * online visit could not load it. Like the PDF preload it never throws and does nothing without IndexedDB.
 */
export function preloadLocalStore(): void {
  if (browserDatabase() === null) return;
  loadAdapter().catch(() => undefined);
}
