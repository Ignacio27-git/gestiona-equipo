import type { RecordedEvent } from "@/domain/match/events";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { trimmedOrNull } from "@/domain/shared/text-fields";

/** Instants are epoch-ms safe integers; anything else is a structural fault. */
export function isValidInstant(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value);
}

/**
 * Structural validation of a stored log: non-empty unique event ids and
 * integer instants. Anything else a log can hold is resolved by the
 * projection with warnings, never errors. `index` is the position in `log`.
 */
export function validateLog(log: readonly RecordedEvent[]): Result<readonly RecordedEvent[], FieldError[]> {
  const errors: FieldError[] = [];
  const seen = new Set<string>();
  log.forEach((event, index) => {
    if (trimmedOrNull(event.id) === null) {
      errors.push({ field: "eventId", code: "required", index });
    } else if (seen.has(event.id)) {
      errors.push({ field: "eventId", code: "duplicate", eventId: event.id, index });
    } else {
      seen.add(event.id);
    }
    if (!isValidInstant(event.at)) {
      errors.push({ field: "at", code: "not-integer", eventId: event.id, index });
    }
  });
  return errors.length > 0 ? err(errors) : ok(log);
}
