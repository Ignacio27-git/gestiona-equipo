import type { EventId, MatchEvent, RecordedEvent } from "@/domain/match";
import { err, ok, type Result } from "@/domain/shared/result";

import type { LiveFailure } from "./live-ports";

/**
 * The period end an Undo may void: the latest one that is not already voided and that no later period start follows
 * (S4.6). Null when there is none. Shared by the allowlist and the live view so the button and the server agree.
 */
export function undoablePeriodEnd(log: readonly RecordedEvent[]): EventId | null {
  const last = log.findLast((event) => event.type === "period-ended");
  if (last === undefined) return null;
  const voided = log.some((event) => event.type === "void" && event.targetId === last.id);
  const nextStarted = log.some((event) => event.type === "period-started" && event.sequence > last.sequence);
  return voided || nextStarted ? null : last.id;
}

/**
 * What the live console may record (R4.19): the call-up and the guests are fixed at the lineup, so a lineup after
 * kickoff is `match-started` and bench changes and goals (step 1.9) are `event-not-allowed`; a `void` may only
 * undo the last period end (`undo-not-allowed` otherwise). Structure and D-10 rules are somewhere else.
 */
export function checkAllowed(log: readonly RecordedEvent[], event: MatchEvent): Result<MatchEvent, LiveFailure> {
  switch (event.type) {
    case "period-started":
    case "clock-paused":
    case "clock-resumed":
    case "period-ended":
    case "substitution":
      return ok(event);
    case "lineup-set":
      return log.some((stored) => stored.type === "period-started") ? err({ kind: "match-started" }) : ok(event);
    case "void":
      return undoablePeriodEnd(log) === event.targetId ? ok(event) : err({ kind: "undo-not-allowed" });
    case "bench-player-added":
    case "bench-player-removed":
    case "goal-scored":
    case "opponent-goal-scored":
    case "late-substitution": // admitted in batch 4 (AD9)
      return err({ kind: "event-not-allowed" });
  }
}
