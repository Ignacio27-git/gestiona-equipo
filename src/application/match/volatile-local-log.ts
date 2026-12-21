import {
  planDiscard,
  planMarkSynced,
  type LocalEventLog,
  type LocalRecord,
  type OrphanRecord,
} from "./local-log";
import type { LocalClaim } from "./recording-claim";
import { sameEventContent, type RecordedEvent } from "@/domain/match";
import { err, ok } from "@/domain/shared/result";

export interface VolatileLocalLogOptions {
  /** Makes the device id; injected so tests are deterministic. Defaults to `crypto.randomUUID`. */
  readonly newDeviceId?: () => string;
}

/**
 * `LocalEventLog` that lives in memory only. It is the device's fallback when IndexedDB is missing or fails (PD2: the
 * match still runs, with a permanent warning that nothing is saved) and the double for tests of the layers above. It
 * behaves like the IndexedDB adapter: per-match sequences that continue after the last stored one, idempotent
 * append, `pending`/`synced` rows, an atomic `adopt`/`markSynced`, claims, orphans and the purges. The device id
 * lasts as long as the page (MRC-1). Everything handed out is a copy.
 */
export function createVolatileLocalEventLog({ newDeviceId = () => crypto.randomUUID() }: VolatileLocalLogOptions = {}): LocalEventLog {
  const matches = new Map<string, LocalRecord[]>();
  const orphans = new Map<string, OrphanRecord[]>();
  const claims = new Map<string, LocalClaim>();
  let deviceId: string | null = null;

  const rowsOf = (matchId: string): LocalRecord[] => matches.get(matchId) ?? [];
  const orphansOf = (matchId: string): OrphanRecord[] => orphans.get(matchId) ?? [];
  const plain = (row: LocalRecord): RecordedEvent => {
    const { syncState, ...event } = structuredClone(row);
    void syncState;
    return event;
  };
  const pendingOf = (matchId: string): LocalRecord[] => rowsOf(matchId).filter((row) => row.syncState === "pending");
  const store = (matchId: string, rows: readonly LocalRecord[]): void => {
    if (rows.length === 0) matches.delete(matchId);
    else matches.set(matchId, rows.toSorted((a, b) => a.sequence - b.sequence));
  };
  const everyMatch = (): string[] => [...new Set([...matches.keys(), ...orphans.keys(), ...claims.keys()])];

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

    async markSynced(matchId, confirmed, serverLog) {
      const planned = planMarkSynced(structuredClone(rowsOf(matchId)), confirmed, structuredClone([...serverLog]));
      if (!planned.ok) return planned;
      store(matchId, planned.value.rows);
      return ok(planned.value.rows.map(plain));
    },
    async pendingRecords(matchId) {
      return pendingOf(matchId).map(plain);
    },
    async pendingCount(matchId) {
      return matchId === undefined ? [...matches.values()].reduce((sum, rows) => sum + rows.filter((row) => row.syncState === "pending").length, 0) : pendingOf(matchId).length;
    },
    async isFullySynced(matchId) {
      return pendingOf(matchId).length === 0;
    },
    async listMatchesWithPending() {
      return [...matches.keys()].map((matchId) => ({ matchId, pending: pendingOf(matchId).length })).filter((entry) => entry.pending > 0);
    },
    async discardRejected(matchId, eventId) {
      const planned = planDiscard(rowsOf(matchId), eventId, new Set(orphansOf(matchId).map((orphan) => orphan.eventId)));
      if (!planned.ok) return planned;
      store(matchId, planned.value);
      return ok(undefined);
    },

    async listOrphans(matchId) {
      return structuredClone(orphansOf(matchId));
    },
    async orphanCount(matchId) {
      return matchId === undefined ? [...orphans.values()].reduce((sum, list) => sum + list.length, 0) : orphansOf(matchId).length;
    },
    async orphanCounts() {
      return [...orphans.entries()].filter(([, list]) => list.length > 0).map(([matchId, list]) => ({ matchId, orphans: list.length }));
    },
    async orphanPending(matchId, epoch, orphanedAt) {
      const pending = pendingOf(matchId);
      if (pending.length === 0) return;
      const moved: OrphanRecord[] = pending.map((row) => {
        const { sequence, syncState, ...event } = structuredClone(row);
        void syncState;
        return { matchId, eventId: row.id, epoch, event, localSequence: sequence, orphanedAt };
      });
      orphans.set(matchId, [...orphansOf(matchId), ...moved].toSorted((a, b) => a.localSequence - b.localSequence || a.orphanedAt - b.orphanedAt));
      store(matchId, rowsOf(matchId).filter((row) => row.syncState !== "pending"));
    },

    async getClaim(matchId) {
      const claim = claims.get(matchId);
      return claim === undefined ? null : { ...claim };
    },
    async setClaim(claim) {
      claims.set(claim.matchId, { ...claim });
    },
    async getOrCreateDeviceId() {
      deviceId ??= newDeviceId();
      return deviceId;
    },

    async purgeSettledMatches(exceptMatchId) {
      const purged: string[] = [];
      for (const [matchId, claim] of claims) {
        if (matchId === exceptMatchId || claim.status !== "released") continue;
        if (pendingOf(matchId).length > 0 || rowsOf(matchId).length === 0) continue;
        matches.delete(matchId);
        purged.push(matchId);
      }
      return purged;
    },
    async purgeMatchesWithoutPending() {
      const matchIds: string[] = [];
      let deletedOrphans = 0;
      for (const matchId of everyMatch()) {
        if (pendingOf(matchId).length > 0) continue;
        deletedOrphans += orphansOf(matchId).length;
        matches.delete(matchId);
        orphans.delete(matchId);
        claims.delete(matchId);
        matchIds.push(matchId);
      }
      return { matchIds, orphans: deletedOrphans };
    },
  };
}
