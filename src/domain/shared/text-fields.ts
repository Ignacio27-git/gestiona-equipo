import type { FieldError, FieldPath } from "./field-error";

export const NAME_MAX_LENGTH = 60;

export function trimmedOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** Trimmed, required id; pushes `required` on `field` and returns undefined otherwise. */
export function validateId(field: FieldPath, id: unknown, errors: FieldError[]): string | undefined {
  const trimmed = trimmedOrNull(id);
  if (trimmed === null) {
    errors.push({ field, code: "required" });
    return undefined;
  }
  return trimmed;
}

/** Trimmed, required name of at most NAME_MAX_LENGTH characters after trim. */
export function validateName(field: FieldPath, name: unknown, errors: FieldError[]): string | undefined {
  const trimmed = trimmedOrNull(name);
  if (trimmed === null) {
    errors.push({ field, code: "required" });
    return undefined;
  }
  if (trimmed.length > NAME_MAX_LENGTH) {
    errors.push({ field, code: "out-of-range", min: 1, max: NAME_MAX_LENGTH });
    return undefined;
  }
  return trimmed;
}
