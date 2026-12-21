import type { LocalEventLog, LocalRecord } from "./local-log";
import { sameEventContent, type RecordedEvent } from "@/domain/match";
import { err, ok } from "@/domain/shared/result";

/**
 * `LocalEventLog` that lives in memory only. It is the device's fallback when IndexedDB is missing or fails (PD2: the
 * match still runs, with a permanent warning that nothing is saved) and the double for tests of the layers above. It
 * behaves like the IndexedDB adapter: per-match sequences that continue after the last stored one, idempotent
 * append, `pending`/`synced` rows and an atomic `adopt`. Everything handed out is a copy.
 */
export function createVolatileLocalEventLog(): LocalEventLog {
  const matches = new Map<string, LocalRecord[]>();
  const rowsOf = (matchId: string): LocalRecord[] => matches.get(matchId) ?? [];
  const plain = (row: LocalRecord): RecordedEvent => {
    const { syncState, ...event } = structuredClone(row);
    void syncState;
    return event;
  };

  return {
    async append(matchId, event) {
      const rows = rowsOf(matchId);
      const existing = rows.find((row) => row.id === event.id);
      if (existing) {
        return sameEventContent(plain(existing), event)
          ? ok(plain(existing))
          : err([{ field: "eventId", code: "duplicate", eventId: event.id }]);
      }
      const sequence = rows.reduce((max, row) => Math.max(max, row.sequence), 0) + 1;
      const row: LocalRecord = { ...structuredClone(event), sequence, syncState: "pending" };
      matches.set(matchId, [...rows, row]);
      return ok(plain(row));
    },
    async list(matchId) {
      return rowsOf(matchId).map(plain);
    },
    async adopt(matchId, plan) {
      const rows = rowsOf(matchId);
      const planned = plan(structuredClone(rows));
      const adopted: LocalRecord[] = planned.map((event) => ({ ...structuredClone(event), syncState: "synced" }));
      const next = [...rows, ...adopted].toSorted((a, b) => a.sequence - b.sequence);
      matches.set(matchId, next);
      return next.map(plain);
    },
  };
}
