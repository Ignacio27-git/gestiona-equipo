import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";

export const SHIRT_NUMBER_BOUNDS = { min: 1, max: 99 } as const;

/** An optional shirt number is an integer from 1 to 99; uniqueness is never checked. */
export function validateShirtNumber(value: unknown): Result<number, FieldError> {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return err({ field: "shirtNumber", code: "not-integer" });
  }
  if (value < SHIRT_NUMBER_BOUNDS.min || value > SHIRT_NUMBER_BOUNDS.max) {
    return err({ field: "shirtNumber", code: "out-of-range", ...SHIRT_NUMBER_BOUNDS });
  }
  return ok(value);
}
