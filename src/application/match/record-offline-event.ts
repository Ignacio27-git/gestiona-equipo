import { sameEventContent, type MatchId, type RecordedEvent } from "@/domain/match";
import { err, ok, type Result } from "@/domain/shared/result";
import type { MatchFormat } from "@/domain/team";

import { checkAllowed } from "./event-allowlist";
import type { MatchEventStore } from "./event-store";
import type { LiveFailure } from "./live-ports";
import { parseMatchEvent } from "./parse-event";
import { recordMatchEvent } from "./record-match-event";

/**
 * Records one console event in the device's own log (R4.17, D-49). It runs the checks the server action runs, minus
 * the ones that need the server (who is signed in and which players exist): structure (`parseMatchEvent`), an exact
 * retry of a stored event (an idempotent success, D-12), the console allowlist and the domain's append-time rules.
 * A rejected event is never stored. D-10 warnings never reject (R4.10): they come out of the projection. A storage
 * failure is not caught here: it propagates so the caller can offer a retry, which is safe by event id.
 */
export async function recordOfflineEvent(
  store: MatchEventStore,
  matchId: MatchId,
  format: MatchFormat,
  input: unknown,
): Promise<Result<RecordedEvent, LiveFailure>> {
  const parsed = parseMatchEvent(input);
  if (!parsed.ok) return err({ kind: "invalid", issues: parsed.error });
  const event = parsed.value;

  const log = await store.list(matchId);
  const stored = log.find((record) => record.id === event.id);
  if (stored !== undefined && sameEventContent(stored, event)) return ok(stored);

  const allowed = checkAllowed(log, event);
  if (!allowed.ok) return allowed;

  const recorded = await recordMatchEvent(store, matchId, event, format);
  return recorded.ok ? recorded : err({ kind: "invalid", issues: recorded.error });
}
