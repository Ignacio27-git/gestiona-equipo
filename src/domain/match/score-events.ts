import type { MatchEventType, RecordedEvent } from "@/domain/match/events";

/**
 * The event types that carry the score and the clock, and nothing else: no lineup, bench, substitution, manual
 * minute or tactical event. A log reduced to these (and the voids that reach them) still folds to the same score,
 * goals and clock, but cannot give playing time. It mirrors the whitelist of the family RPC (`family_calendar`).
 */
export const SCORE_EVENT_TYPES: readonly MatchEventType[] = [
  "period-started",
  "clock-paused",
  "clock-resumed",
  "period-ended",
  "goal-scored",
  "opponent-goal-scored",
];

const SCORE_TYPE_SET: ReadonlySet<string> = new Set(SCORE_EVENT_TYPES);

/**
 * The score-only view of a log, in its original order. A `void` is kept only when its target is kept (directly or as
 * another kept void), so a void of a substitution, or of a void of a substitution, is dropped. Total: unknown types
 * and voids aimed at nothing are dropped, never an error.
 */
export function scoreEvents(log: readonly RecordedEvent[]): RecordedEvent[] {
  const kept = new Set<string>();
  for (const event of log) {
    if (SCORE_TYPE_SET.has(event.type)) kept.add(event.id);
  }
  // A void may chain through other voids, in any stored order: grow the kept set until nothing new joins it.
  let grew = true;
  while (grew) {
    grew = false;
    for (const event of log) {
      if (event.type === "void" && !kept.has(event.id) && kept.has(event.targetId)) {
        kept.add(event.id);
        grew = true;
      }
    }
  }
  return log.filter((event) => kept.has(event.id));
}
