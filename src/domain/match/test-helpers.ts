import type { MatchEvent, RecordedEvent } from "@/domain/match/events";

/** Test-only: stores events in array order, assigning sequence 1..n like a store would. */
export function recorded(events: readonly MatchEvent[]): RecordedEvent[] {
  return events.map((event, index) => ({ ...event, sequence: index + 1 }));
}
