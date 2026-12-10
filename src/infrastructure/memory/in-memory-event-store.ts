import type { MatchEventStore } from "@/application/match/event-store";
import { sameEventContent, type RecordedEvent } from "@/domain/match/events";
import { err, ok } from "@/domain/shared/result";

/**
 * In-memory `MatchEventStore` for tests and development. It follows the port
 * contract exactly: per-match sequences from 1, idempotent by event id, and
 * defensive copies in both directions so callers can never mutate stored data.
 */
export function createInMemoryEventStore(): MatchEventStore {
  const matches = new Map<string, RecordedEvent[]>();

  return {
    async append(matchId, event) {
      const log = matches.get(matchId) ?? [];
      const existing = log.find((record) => record.id === event.id);
      if (existing) {
        return sameEventContent(existing, event)
          ? ok(structuredClone(existing))
          : err([{ field: "eventId", code: "duplicate", eventId: event.id }]);
      }
      const record: RecordedEvent = { ...structuredClone(event), sequence: log.length + 1 };
      matches.set(matchId, [...log, record]);
      return ok(structuredClone(record));
    },
    async list(matchId) {
      return structuredClone(matches.get(matchId) ?? []);
    },
  };
}
