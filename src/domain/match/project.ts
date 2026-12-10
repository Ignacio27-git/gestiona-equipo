import type { RecordedEvent } from "@/domain/match/events";
import { foldMatch, type FoldResult } from "@/domain/match/fold";
import { resolveVoids } from "@/domain/match/resolve-voids";
import { isValidInstant, validateLog } from "@/domain/match/validate-log";
import { deepFreeze } from "@/domain/shared/deep-freeze";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import type { MatchFormat } from "@/domain/team";

/** Everything a screen or report needs, derived from the events alone. */
export type MatchProjection = FoldResult;

/**
 * Pure, total projection of a stored log: validate -> resolve voids (which
 * puts the events in canonical order) -> fold -> deep freeze. Only structural
 * faults of the log (or an invalid `now`) are errors; any rule an old log
 * breaks is reported in `warnings` and the offending event is applied
 * best-effort or ignored. `now` only closes the running segment of an open
 * period, so a closed log gives the same result for any `now`.
 */
export function projectMatch(
  log: readonly RecordedEvent[],
  format: MatchFormat,
  now: number,
): Result<MatchProjection, FieldError[]> {
  const errors: FieldError[] = [];
  if (!isValidInstant(now)) errors.push({ field: "now", code: "not-integer" });
  const valid = validateLog(log);
  if (!valid.ok) errors.push(...valid.error);
  if (errors.length > 0) return err(errors);

  const resolved = resolveVoids(log);
  const folded = foldMatch(resolved.events, format, now);
  return ok(deepFreeze({ ...folded, warnings: [...resolved.warnings, ...folded.warnings] }));
}
