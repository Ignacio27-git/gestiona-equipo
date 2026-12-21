import type { Page } from "@playwright/test";

/** One event as the browser's own store keeps it (D-49): the event, its per-match sequence and its sync marker. */
export interface LocalEventRow {
  readonly eventId: string;
  readonly sequence: number;
  readonly syncState: "pending" | "synced";
  readonly event: { readonly id: string; readonly type: string };
}

/**
 * Reads the match's rows straight from the page's IndexedDB (database `ge-local`, store `events`), so a spec can wait
 * until the console has stored an event before it reloads. Resolves with no rows while the database does not exist.
 */
export function localEventRows(page: Page, matchId: string): Promise<LocalEventRow[]> {
  return page.evaluate(async (id) => {
    const names = (await indexedDB.databases()).map((database) => database.name);
    if (!names.includes("ge-local")) return [];
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("ge-local");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      if (!db.objectStoreNames.contains("events")) return [];
      const rows = await new Promise<(LocalEventRow & { matchId: string })[]>((resolve, reject) => {
        const request = db.transaction("events", "readonly").objectStore("events").getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return rows.filter((row) => row.matchId === id).sort((a, b) => a.sequence - b.sequence);
    } finally {
      db.close();
    }
  }, matchId);
}
