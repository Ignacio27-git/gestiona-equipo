import type { MatchEvent, RecordedEvent } from "@/domain/match/events";
import type { MatchId } from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import type { Result } from "@/domain/shared/result";

/**
 * Append-only store of match events (D-11), the only way the live match
 * persists. There is no update or delete: a correction is a new event.
 */
export interface MatchEventStore {
  /**
   * Stores `event` at the next per-match sequence (1, 2, ...). Idempotent by
   * event id (D-12): appending an id that is already stored with identical
   * content returns the stored record and changes nothing. The same id with
   * different content is reported as a `duplicate` error value, never thrown.
   */
  append(matchId: MatchId, event: MatchEvent): Promise<Result<RecordedEvent, FieldError[]>>;
  /** Copies of the match's events in sequence order; an unknown match has none. */
  list(matchId: MatchId): Promise<readonly RecordedEvent[]>;
}
