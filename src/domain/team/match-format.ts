import { err, ok, type Result } from "@/domain/shared/result";
import type { FieldError } from "@/domain/shared/field-error";

export type SubstitutionLimit =
  | { readonly kind: "unlimited" }
  | { readonly kind: "limited"; readonly max: number }
  | { readonly kind: "unset" };

export interface SubstitutionRules {
  readonly reentry: boolean;
  readonly maxSubstitutions: SubstitutionLimit;
}

export interface MatchFormat {
  readonly playersOnField: number;
  readonly periods: number;
  readonly periodMinutes: number;
  readonly substitutions: SubstitutionRules;
}

export const FORMAT_BOUNDS = {
  playersOnField: { min: 1, max: 11 },
  periods: { min: 1, max: 4 },
  periodMinutes: { min: 1, max: 60 },
  maxSubstitutions: { min: 1 },
} as const;

/** The only team sizes a match can be played with: F7, F8 and F11. */
export const PLAYERS_ON_FIELD_OPTIONS = [7, 8, 11] as const;

type NumericField = "periods" | "periodMinutes";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Shared integer check: not-integer wins over range, so no range error for non-integers. */
function checkInt(
  field: NumericField | "substitutions.maxSubstitutions",
  value: unknown,
  bounds: { readonly min: number; readonly max?: number },
  errors: FieldError[],
): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    errors.push({ field, code: "not-integer" });
    return undefined;
  }
  const belowMin = value < bounds.min;
  const aboveMax = bounds.max !== undefined && value > bounds.max;
  if (belowMin || aboveMax) {
    errors.push({ field, code: "out-of-range", ...bounds });
    return undefined;
  }
  return value;
}

/** Integer check against a closed set: not-integer wins over not-allowed. */
function checkAllowed(
  field: "playersOnField",
  value: unknown,
  allowed: readonly number[],
  errors: FieldError[],
): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    errors.push({ field, code: "not-integer" });
    return undefined;
  }
  if (!allowed.includes(value)) {
    errors.push({ field, code: "not-allowed", allowed });
    return undefined;
  }
  return value;
}

function checkLimit(value: unknown, errors: FieldError[]): SubstitutionLimit | undefined {
  const field = "substitutions.maxSubstitutions";
  if (isRecord(value)) {
    if (value.kind === "unlimited") return { kind: "unlimited" };
    if (value.kind === "unset") return { kind: "unset" };
    if (value.kind === "limited") {
      const max = checkInt(field, value.max, FORMAT_BOUNDS.maxSubstitutions, errors);
      return max === undefined ? undefined : { kind: "limited", max };
    }
  }
  errors.push({ field, code: "unknown-kind" });
  return undefined;
}

function checkSubstitutions(value: unknown, errors: FieldError[]): SubstitutionRules | undefined {
  const rules = isRecord(value) ? value : {};
  const before = errors.length;
  if (typeof rules.reentry !== "boolean") {
    errors.push({ field: "substitutions.reentry", code: "not-boolean" });
  }
  const maxSubstitutions = checkLimit(rules.maxSubstitutions, errors);
  if (errors.length > before || maxSubstitutions === undefined) return undefined;
  return { reentry: rules.reentry as boolean, maxSubstitutions };
}

/** Validates every field and returns a fresh MatchFormat, or all field errors. */
export function validateMatchFormat(format: MatchFormat): Result<MatchFormat, FieldError[]> {
  const errors: FieldError[] = [];
  const playersOnField = checkAllowed("playersOnField", format.playersOnField, PLAYERS_ON_FIELD_OPTIONS, errors);
  const periods = checkInt("periods", format.periods, FORMAT_BOUNDS.periods, errors);
  const periodMinutes = checkInt("periodMinutes", format.periodMinutes, FORMAT_BOUNDS.periodMinutes, errors);
  const substitutions = checkSubstitutions(format.substitutions, errors);

  if (errors.length > 0) return err(errors);
  return ok({
    playersOnField: playersOnField as number,
    periods: periods as number,
    periodMinutes: periodMinutes as number,
    substitutions: substitutions as SubstitutionRules,
  });
}
