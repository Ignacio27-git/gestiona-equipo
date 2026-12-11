import { buildLiveView, type LiveRosterEntry } from "@/application/match/live-view";
import type { MatchWarning, RecordedEvent } from "@/domain/match";
import type { PlayerId } from "@/domain/player";
import type { MatchFormat } from "@/domain/team";

const PREVIEW_ID = "preview-substitution";

/**
 * The D-10 warnings a substitution would raise if it were recorded now: the same projection the console uses, run
 * over the log plus the hypothetical event, keeping only the warnings of that event. Informational: a warning never
 * blocks the change (R4.10). A log the projection cannot read previews nothing.
 */
export function previewSubstitution(input: {
  readonly log: readonly RecordedEvent[];
  readonly format: MatchFormat;
  readonly roster: readonly LiveRosterEntry[];
  readonly now: number;
  readonly outPlayerId: PlayerId;
  readonly inPlayerId: PlayerId;
}): readonly MatchWarning[] {
  const sequence = input.log.reduce((max, event) => Math.max(max, event.sequence), 0) + 1;
  const latest = input.log.reduce((max, event) => Math.max(max, event.at), 0);
  const hypothetical: RecordedEvent = {
    id: PREVIEW_ID,
    at: Math.max(input.now, latest),
    type: "substitution",
    outPlayerId: input.outPlayerId,
    inPlayerId: input.inPlayerId,
    sequence,
  };
  const view = buildLiveView({ log: [...input.log, hypothetical], format: input.format, roster: input.roster, now: hypothetical.at });
  return view.ok ? view.value.warnings.filter((warning) => warning.eventId === PREVIEW_ID) : [];
}
