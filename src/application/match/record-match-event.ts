import type { MatchEventStore } from "@/application/match/event-store";
import { checkAppend, sameEventContent, type MatchEvent, type RecordedEvent } from "@/domain/match";
import type { MatchId } from "@/domain/match";
import type { FieldError } from "@/domain/shared/field-error";
import { ok, type Result } from "@/domain/shared/result";
import type { MatchFormat } from "@/domain/team";

/**
 * Records one event in a match: an exact retry of an already stored event is
 * a success that returns the stored record (D-12); otherwise the event must
 * pass `checkAppend` against the current log and the match's frozen format and only then is it appended.
 * A rejected event is never stored.
 */
export async function recordMatchEvent(
  store: MatchEventStore,
  matchId: MatchId,
  event: MatchEvent,
  format: MatchFormat,
): Promise<Result<RecordedEvent, FieldError[]>> {
  const log = await store.list(matchId);
  const existing = log.find((record) => record.id === event.id);
  if (existing && sameEventContent(existing, event)) return ok(existing);

  const checked = checkAppend(log, event, format);
  if (!checked.ok) return checked;
  return store.append(matchId, checked.value);
}
