export type FieldPath =
  | "id"
  | "name"
  | "format"
  | "playersOnField"
  | "periods"
  | "periodMinutes"
  | "substitutions.reentry"
  | "substitutions.maxSubstitutions"
  | "kits"
  | "kits.id"
  | "kits.name"
  | "kitId"
  | "teamId"
  | "matchId"
  | "shirtNumber";

export type ErrorCode =
  | "required"
  | "not-integer"
  | "out-of-range"
  | "not-boolean"
  | "unknown-kind"
  | "unknown-kit"
  | "duplicate"
  | "mismatch";

/**
 * A single validation failure; `min`/`max` are set for `out-of-range`.
 * `kitId` says which kit a per-kit error is about; `index` is the position of
 * a kit in the `createTeam` kits input.
 */
export interface FieldError {
  readonly field: FieldPath;
  readonly code: ErrorCode;
  readonly min?: number;
  readonly max?: number;
  readonly kitId?: string;
  readonly index?: number;
}
