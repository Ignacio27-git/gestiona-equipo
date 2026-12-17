import { MATCH_EVENT_TYPES, type GoalMinute, type MatchEvent, type MatchEventType } from "@/domain/match";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";

/** Longest event id the store accepts (`match_events.event_id`). */
const EVENT_ID_MAX_LENGTH = 64;

/** Every type the domain knows: the single list, so a new event type needs no second edit here. */
const TYPES: readonly MatchEventType[] = MATCH_EVENT_TYPES;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

function parseMinute(value: unknown, errors: FieldError[]): GoalMinute | undefined {
  if (value === undefined) return undefined;
  const isCount = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n >= 1;
  if (isRecord(value) && isCount(value.period) && isCount(value.minute)) {
    return { period: value.period as number, minute: value.minute as number };
  }
  errors.push({ field: "minute", code: "required" });
  return undefined;
}

/** The optional formation pair of a lineup: both fields or neither; a half pair or a malformed entry is an error. */
function parseFormationPair(raw: Record<string, unknown>, errors: FieldError[]): Record<string, unknown> {
  const { formationId, slots } = raw;
  if (formationId === undefined && slots === undefined) return {};
  if (slots === undefined) return errors.push({ field: "slots", code: "required" }), {};
  if (formationId === undefined) return errors.push({ field: "formationId", code: "required" }), {};
  return parseRequiredPair(formationId, slots, errors);
}

/** A formation id with its slot entries, both mandatory; stray keys inside an entry are dropped. */
function parseRequiredPair(formationId: unknown, slots: unknown, errors: FieldError[]): Record<string, unknown> {
  let valid = true;
  if (!isText(formationId)) {
    errors.push({ field: "formationId", code: "required" });
    valid = false;
  }
  const entries = Array.isArray(slots) ? (slots as unknown[]) : null;
  if (entries === null || !entries.every((entry) => isRecord(entry) && isText(entry.slotId) && isText(entry.playerId))) {
    errors.push({ field: "slots", code: "required" });
    valid = false;
  }
  if (!valid || entries === null) return {};
  return {
    formationId,
    slots: entries.map((entry) => ({ slotId: (entry as Record<string, unknown>).slotId, playerId: (entry as Record<string, unknown>).playerId })),
  };
}

function playerField(raw: Record<string, unknown>, key: string, errors: FieldError[]): string {
  if (isText(raw[key])) return raw[key];
  errors.push({ field: "playerId", code: "required" });
  return "";
}

/** The fields of one event type, rebuilt from scratch so unknown keys never travel on. */
function parseBody(type: MatchEventType, raw: Record<string, unknown>, errors: FieldError[]): Record<string, unknown> {
  switch (type) {
    case "lineup-set": {
      const starters = isTextList(raw.starters) ? raw.starters : (errors.push({ field: "starters", code: "required" }), []);
      const bench = isTextList(raw.bench) ? raw.bench : (errors.push({ field: "bench", code: "required" }), []);
      return { starters, bench, ...parseFormationPair(raw, errors) };
    }
    case "bench-player-added":
    case "bench-player-removed":
      return { playerId: playerField(raw, "playerId", errors) };
    case "substitution":
      return { outPlayerId: playerField(raw, "outPlayerId", errors), inPlayerId: playerField(raw, "inPlayerId", errors) };
    case "late-substitution": {
      const out = playerField(raw, "outPlayerId", errors);
      const inn = playerField(raw, "inPlayerId", errors);
      const minute = parseMinute(raw.minute, errors);
      if (raw.minute === undefined) errors.push({ field: "minute", code: "required" });
      return minute === undefined ? { outPlayerId: out, inPlayerId: inn } : { outPlayerId: out, inPlayerId: inn, minute };
    }
    case "void":
      if (isText(raw.targetId)) return { targetId: raw.targetId };
      errors.push({ field: "targetId", code: "required" });
      return { targetId: "" };
    case "goal-scored": {
      const body: Record<string, unknown> = {};
      if (raw.scorer !== undefined) {
        if (isText(raw.scorer)) body.scorer = raw.scorer;
        else errors.push({ field: "scorer", code: "required" });
      }
      if (raw.opponentOwnGoal !== undefined) {
        if (typeof raw.opponentOwnGoal === "boolean") body.opponentOwnGoal = raw.opponentOwnGoal;
        else errors.push({ field: "opponentOwnGoal", code: "not-boolean" });
      }
      const minute = parseMinute(raw.minute, errors);
      return minute === undefined ? body : { ...body, minute };
    }
    case "opponent-goal-scored": {
      const minute = parseMinute(raw.minute, errors);
      return minute === undefined ? {} : { minute };
    }
    case "formation-changed":
      return parseRequiredPair(raw.formationId, raw.slots, errors);
    case "positions-swapped":
      return { firstPlayerId: playerField(raw, "firstPlayerId", errors), secondPlayerId: playerField(raw, "secondPlayerId", errors) };
    case "player-moved": {
      const playerId = playerField(raw, "playerId", errors);
      if (isText(raw.slotId)) return { playerId, slotId: raw.slotId };
      errors.push({ field: "slotId", code: "required" });
      return { playerId, slotId: "" };
    }
    case "period-started":
    case "clock-paused":
    case "clock-resumed":
    case "period-ended":
      return {};
  }
}

/**
 * Turns an untrusted payload (a Server Action argument) into a domain event, or lists what is wrong with it. This is
 * structure only, no business rule: the allowlist, the participants and `checkAppend` come after. The result is
 * rebuilt from the known fields, so a stray key (a forged `sequence`, say) is dropped and never stored.
 */
export function parseMatchEvent(input: unknown): Result<MatchEvent, FieldError[]> {
  if (!isRecord(input)) return err([{ field: "event", code: "required" }]);
  const errors: FieldError[] = [];

  const id = input.id;
  if (!isText(id)) errors.push({ field: "eventId", code: "required" });
  else if (id.length > EVENT_ID_MAX_LENGTH) errors.push({ field: "eventId", code: "out-of-range", min: 1, max: EVENT_ID_MAX_LENGTH });
  const at = input.at;
  if (typeof at !== "number" || !Number.isSafeInteger(at)) errors.push({ field: "at", code: "not-integer" });

  const type = TYPES.find((known) => known === input.type);
  if (type === undefined) {
    errors.push({ field: "type", code: "unknown-kind" });
    return err(errors);
  }
  const body = parseBody(type, input, errors);
  if (errors.length > 0) return err(errors);
  return ok({ id, at, type, ...body } as MatchEvent);
}
