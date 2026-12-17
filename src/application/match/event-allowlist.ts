import { CORRECTABLE_TYPES, type EventId, type MatchEvent, type MatchEventType, type RecordedEvent } from "@/domain/match";
import { activeVoidsByTarget } from "@/domain/match/resolve-voids";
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

const isCorrectable = (type: MatchEventType): boolean => CORRECTABLE_TYPES.includes(type);

/** One correctable event of the log with its void state (AD9): `voidTargetId` is the active void to void again to restore it. */
export interface CorrectionBase {
  readonly eventId: EventId;
  readonly type: MatchEventType;
  readonly voided: boolean;
  readonly voidTargetId: EventId | null;
}

/** The correctable events (goals, substitutions, late substitutions, tactical events) in canonical order, voided ones included. */
export function correctionEntries(log: readonly RecordedEvent[]): CorrectionBase[] {
  const voidedBy = activeVoidsByTarget(log);
  return [...log]
    .sort((a, b) => a.at - b.at || a.sequence - b.sequence)
    .filter((event) => isCorrectable(event.type))
    .map((event) => ({
      eventId: event.id,
      type: event.type,
      voided: voidedBy.has(event.id),
      voidTargetId: voidedBy.get(event.id) ?? null,
    }));
}

/**
 * A void is admitted (AD9) when it undoes the last period end, voids an effective correctable event, or restores one
 * (voids the active void over it). Anything else is `undo-not-allowed`.
 */
function voidAllowed(log: readonly RecordedEvent[], targetId: EventId): boolean {
  if (undoablePeriodEnd(log) === targetId) return true;
  const target = log.find((event) => event.id === targetId);
  if (target === undefined) return false;
  const voidedBy = activeVoidsByTarget(log);
  if (isCorrectable(target.type)) return !voidedBy.has(target.id);
  if (target.type !== "void") return false;
  const underlying = log.find((event) => event.id === target.targetId);
  return underlying !== undefined && isCorrectable(underlying.type) && voidedBy.get(underlying.id) === target.id;
}

/**
 * What the live console may record (R4.19, LM2): the call-up and the guests are fixed at the lineup, so a lineup after
 * kickoff is `match-started` and bench changes are `event-not-allowed`. Goals, late substitutions and voids (see
 * {@link voidAllowed}) are admitted before and after the match ended while it is not archived. Structure and D-10
 * rules are somewhere else.
 */
export function checkAllowed(log: readonly RecordedEvent[], event: MatchEvent): Result<MatchEvent, LiveFailure> {
  switch (event.type) {
    case "period-started":
    case "clock-paused":
    case "clock-resumed":
    case "period-ended":
    case "substitution":
    case "goal-scored":
    case "opponent-goal-scored":
    case "late-substitution":
    case "formation-changed":
    case "positions-swapped":
    case "player-moved":
      return ok(event);
    case "lineup-set":
      return log.some((stored) => stored.type === "period-started") ? err({ kind: "match-started" }) : ok(event);
    case "void":
      return voidAllowed(log, event.targetId) ? ok(event) : err({ kind: "undo-not-allowed" });
    case "bench-player-added":
    case "bench-player-removed":
      return err({ kind: "event-not-allowed" });
  }
}
