import { findFormation } from "@/domain/formation";
import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import { isVoidable } from "@/domain/match/events";
import { checkGoal, checkGoalMinute } from "@/domain/match/goals";
import { lockedPeriodEnd } from "@/domain/match/resolve-voids";
import { isValidInstant } from "@/domain/match/validate-log";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { trimmedOrNull } from "@/domain/shared/text-fields";
import type { MatchFormat } from "@/domain/team";

function isBlank(value: unknown): boolean {
  return typeof value !== "string" || trimmedOrNull(value) === null;
}

function checkPlayers(event: MatchEvent): FieldError[] {
  switch (event.type) {
    case "lineup-set": {
      const all = [...event.starters, ...event.bench];
      if (all.some(isBlank)) return [{ field: "playerId", code: "required", eventId: event.id }];
      if (new Set(all).size !== all.length) return [{ field: "playerId", code: "duplicate", eventId: event.id }];
      return [];
    }
    case "substitution":
    case "late-substitution":
      return isBlank(event.outPlayerId) || isBlank(event.inPlayerId)
        ? [{ field: "playerId", code: "required", eventId: event.id }]
        : [];
    case "bench-player-added":
    case "bench-player-removed":
      return isBlank(event.playerId) ? [{ field: "playerId", code: "required", eventId: event.id }] : [];
    default:
      return [];
  }
}

/**
 * A new lineup never names more starters than the frozen format has players on the field, and its formation pair
 * (both fields or neither) must cover exactly the starters. Stored events are never re-validated: only the event
 * being appended goes through here.
 */
function checkLineupFormation(event: MatchEvent, format: MatchFormat): FieldError[] {
  if (event.type !== "lineup-set") return [];
  const errors: FieldError[] = [];
  const eventId = event.id;
  const max = format.playersOnField;
  if (event.starters.length > max) errors.push({ field: "starters", code: "out-of-range", max, eventId });
  const { formationId, slots } = event;
  if (formationId === undefined && slots === undefined) return errors;
  if (slots === undefined) return [...errors, { field: "slots", code: "required", eventId }];
  if (formationId === undefined) return [...errors, { field: "formationId", code: "required", eventId }];
  const formation = findFormation(formationId, max);
  if (formation === undefined) return [...errors, { field: "formationId", code: "unknown-formation", eventId }];

  const known = new Set(formation.slots.map((slot) => slot.id));
  const seenSlots = new Set<string>();
  const seenPlayers = new Set<string>();
  slots.forEach((entry, index) => {
    if (!known.has(entry.slotId)) errors.push({ field: "slots.slotId", code: "unknown-slot", eventId, index });
    else if (seenSlots.has(entry.slotId)) errors.push({ field: "slots.slotId", code: "duplicate", eventId, index });
    seenSlots.add(entry.slotId);
    if (seenPlayers.has(entry.playerId)) errors.push({ field: "slots.playerId", code: "duplicate", eventId, index });
    seenPlayers.add(entry.playerId);
  });
  const starters = new Set(event.starters);
  const covered = seenPlayers.size === starters.size && [...seenPlayers].every((id) => starters.has(id));
  if (!covered) errors.push({ field: "slots", code: "mismatch", eventId });
  return errors;
}

/** A lineup is only accepted before the first period start in canonical order. */
function checkLineupTiming(log: readonly RecordedEvent[], event: MatchEvent): FieldError[] {
  if (event.type !== "lineup-set") return [];
  const started = log.some((stored) => stored.type === "period-started" && stored.at <= event.at);
  return started ? [{ field: "eventId", code: "mismatch", eventId: event.id }] : [];
}

/** The placement minute of a late substitution is required and shaped like a goal's manual minute. */
function checkLateSubstitution(event: MatchEvent): FieldError[] {
  return event.type === "late-substitution" ? checkGoalMinute(event.minute, event.id, { required: true }) : [];
}

/** A goal or late substitution needs a stored period start at or before its instant (same canonical test as the lineup rule). */
function checkGoalTiming(log: readonly RecordedEvent[], event: MatchEvent): FieldError[] {
  if (event.type !== "goal-scored" && event.type !== "opponent-goal-scored" && event.type !== "late-substitution") return [];
  const started = log.some((stored) => stored.type === "period-started" && stored.at <= event.at);
  return started ? [] : [{ field: "at", code: "match-not-started", eventId: event.id }];
}

function checkVoid(log: readonly RecordedEvent[], event: MatchEvent): FieldError[] {
  if (event.type !== "void") return [];
  if (isBlank(event.targetId)) return [{ field: "targetId", code: "required", eventId: event.id }];
  const target = log.find((stored) => stored.id === event.targetId);
  if (target === undefined) return [{ field: "targetId", code: "unknown-event", eventId: event.targetId }];
  if (!isVoidable(target.type)) return [{ field: "targetId", code: "not-voidable", eventId: target.id }];
  const locked = lockedPeriodEnd(log, event.targetId);
  return locked ? [{ field: "targetId", code: "next-period-started", eventId: locked.id }] : [];
}

/**
 * Append-time rules: the only place an event is rejected. Whatever a log
 * already holds is resolved by the projection with warnings instead.
 */
export function checkAppend(
  log: readonly RecordedEvent[],
  event: MatchEvent,
  format: MatchFormat,
): Result<MatchEvent, FieldError[]> {
  const errors: FieldError[] = [];
  if (isBlank(event.id)) errors.push({ field: "eventId", code: "required" });
  else if (log.some((stored) => stored.id === event.id)) {
    errors.push({ field: "eventId", code: "duplicate", eventId: event.id });
  }
  if (!isValidInstant(event.at)) {
    errors.push(isBlank(event.id) ? { field: "at", code: "not-integer" } : { field: "at", code: "not-integer", eventId: event.id });
  }
  errors.push(
    ...checkPlayers(event),
    ...checkLineupTiming(log, event),
    ...checkLineupFormation(event, format),
    ...checkGoal(event, event.id),
    ...checkLateSubstitution(event),
    ...checkGoalTiming(log, event),
    ...checkVoid(log, event),
  );
  return errors.length > 0 ? err(errors) : ok(event);
}
