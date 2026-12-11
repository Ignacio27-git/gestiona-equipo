import type { EventId, GoalMinute, MatchEvent } from "@/domain/match/events";
import type { PlayerId } from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import { trimmedOrNull } from "@/domain/shared/text-fields";

export type GoalSide = "own" | "opponent";

/** One counted goal of the projection. `scorer` is null for opponent own goals and for goals against us. */
export interface GoalEntry {
  readonly eventId: EventId;
  readonly side: GoalSide;
  readonly scorer: PlayerId | null;
  readonly opponentOwnGoal: boolean;
  readonly period: number;
  readonly minute: number;
  readonly minuteSource: "manual" | "derived";
}

export interface Score {
  readonly own: number;
  readonly opponent: number;
}

const MS_PER_MINUTE = 60_000;

/** 1-based minute of play for the elapsed time of a period. Deliberately uncapped: stoppage time keeps growing. */
export function derivedMinute(periodMs: number): number {
  return Math.floor(periodMs / MS_PER_MINUTE) + 1;
}

function isPositiveInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True for a manual minute whose period and minute are both integers >= 1. */
export function isValidGoalMinute(value: unknown): value is GoalMinute {
  return isRecord(value) && isPositiveInteger(value.period) && isPositiveInteger(value.minute);
}

/**
 * Exactly one of a non-blank `scorer` or an effective `opponentOwnGoal`
 * (`=== true`; `false` equals absent). Shared by append (rejects) and fold (ignores the goal).
 */
export function checkGoalAttribution(
  event: { readonly scorer?: unknown; readonly opponentOwnGoal?: unknown },
  eventId: EventId,
): FieldError[] {
  const flag = event.opponentOwnGoal;
  if (flag !== undefined && typeof flag !== "boolean") return [{ field: "opponentOwnGoal", code: "not-boolean", eventId }];
  if (flag === true) {
    return event.scorer === undefined ? [] : [{ field: "opponentOwnGoal", code: "mutually-exclusive", eventId }];
  }
  return trimmedOrNull(event.scorer) === null ? [{ field: "scorer", code: "required", eventId }] : [];
}

/**
 * An absent minute is fine unless `required`; a present one must be an object
 * of two integers >= 1 (shared by goals and late substitutions).
 */
export function checkGoalMinute(minute: unknown, eventId: EventId, options: { readonly required?: boolean } = {}): FieldError[] {
  if (minute === undefined) return options.required === true ? [{ field: "minute", code: "required", eventId }] : [];
  if (!isRecord(minute)) return [{ field: "minute", code: "required", eventId }];
  const errors: FieldError[] = [];
  for (const field of ["period", "minute"] as const) {
    const value = minute[field];
    const path = field === "period" ? "minute.period" : "minute.minute";
    if (typeof value !== "number" || !Number.isSafeInteger(value)) errors.push({ field: path, code: "not-integer", eventId });
    else if (value < 1) errors.push({ field: path, code: "out-of-range", min: 1, eventId });
  }
  return errors;
}

/** Append-time shape rules of a goal event; other event types have none. */
export function checkGoal(event: MatchEvent, eventId: EventId): FieldError[] {
  switch (event.type) {
    case "goal-scored":
      return [...checkGoalAttribution(event, eventId), ...checkGoalMinute(event.minute, eventId)];
    case "opponent-goal-scored":
      return checkGoalMinute(event.minute, eventId);
    default:
      return [];
  }
}
