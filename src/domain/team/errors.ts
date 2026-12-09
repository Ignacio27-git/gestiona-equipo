export type FieldPath =
  | "id"
  | "name"
  | "format"
  | "playersOnField"
  | "periods"
  | "periodMinutes"
  | "substitutions.reentry"
  | "substitutions.maxSubstitutions";

export type ErrorCode =
  | "required"
  | "not-integer"
  | "out-of-range"
  | "not-boolean"
  | "unknown-kind";

/** A single validation failure; `min`/`max` are set for `out-of-range`. */
export interface FieldError {
  readonly field: FieldPath;
  readonly code: ErrorCode;
  readonly min?: number;
  readonly max?: number;
}
