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
  | "deviceId"
  | "epoch"
  | "shirtNumber"
  | "position"
  | "eventId"
  | "at"
  | "targetId"
  | "playerId"
  | "slotId"
  | "scorer"
  | "opponentOwnGoal"
  | "minute"
  | "minute.period"
  | "minute.minute"
  | "now"
  | "opponent"
  | "date"
  | "time"
  | "round"
  | "competition"
  | "isHome"
  | "event"
  | "type"
  | "starters"
  | "bench"
  | "slots"
  | "formationId"
  | "slots.slotId"
  | "slots.playerId"
  | "slots.id"
  | "slots.role"
  | "slots.x"
  | "slots.y";

export type ErrorCode =
  | "required"
  | "not-integer"
  | "out-of-range"
  | "not-allowed"
  | "not-boolean"
  | "unknown-kind"
  | "unknown-kit"
  | "duplicate"
  | "mismatch"
  | "unknown-event"
  | "not-voidable"
  | "next-period-started"
  | "mutually-exclusive"
  | "match-not-started"
  | "invalid-date"
  | "invalid-time"
  | "nonexistent-time"
  | "unknown-player"
  | "unknown-formation"
  | "unknown-slot";

/**
 * A single validation failure; `min`/`max` are set for `out-of-range` and
 * `allowed` lists the accepted values for `not-allowed`.
 * `kitId` says which kit a per-kit error is about; `index` is the position of
 * a kit in the `createTeam` kits input. `eventId` names the match event an
 * error is about (offending or referenced event).
 */
export interface FieldError {
  readonly field: FieldPath;
  readonly code: ErrorCode;
  readonly min?: number;
  readonly max?: number;
  readonly allowed?: readonly number[];
  readonly kitId?: string;
  readonly index?: number;
  readonly eventId?: string;
}
