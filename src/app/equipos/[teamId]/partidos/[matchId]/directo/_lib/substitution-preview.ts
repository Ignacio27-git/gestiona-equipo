import { buildLiveView, type LiveRosterEntry } from "@/application/match/live-view";
import type { MatchEvent, MatchWarning, RecordedEvent } from "@/domain/match";
import type { PlayerId } from "@/domain/player";
import type { MatchFormat } from "@/domain/team";

const PREVIEW_ID = "preview-event";

/** The body of an event the console may preview: a live or late substitution, or a goal (ours or the rival's). */
export type PreviewDraft =
  | { readonly type: "substitution"; readonly outPlayerId: PlayerId; readonly inPlayerId: PlayerId }
  | Pick<Extract<MatchEvent, { type: "late-substitution" }>, "type" | "outPlayerId" | "inPlayerId" | "minute">
  | Pick<Extract<MatchEvent, { type: "goal-scored" }>, "type" | "scorer" | "opponentOwnGoal" | "minute">
  | Pick<Extract<MatchEvent, { type: "opponent-goal-scored" }>, "type" | "minute">;

/**
 * The D-10 warnings an event would raise if it were recorded now: the same projection the console uses, run over the
 * log plus the hypothetical event, keeping only the warnings of that event (clamp, unplayed period and scorer-at-the-
 * minute warnings included). Informational: a warning never blocks the action (R4.10, MC7.1). A log the projection
 * cannot read previews nothing.
 */
export function previewEvent(input: {
  readonly log: readonly RecordedEvent[];
  readonly format: MatchFormat;
  readonly roster: readonly LiveRosterEntry[];
  readonly now: number;
  readonly draft: PreviewDraft;
}): readonly MatchWarning[] {
  const sequence = input.log.reduce((max, event) => Math.max(max, event.sequence), 0) + 1;
  const latest = input.log.reduce((max, event) => Math.max(max, event.at), 0);
  const hypothetical = { ...input.draft, id: PREVIEW_ID, at: Math.max(input.now, latest), sequence } as RecordedEvent;
  const view = buildLiveView({ log: [...input.log, hypothetical], format: input.format, roster: input.roster, now: hypothetical.at });
  return view.ok ? view.value.warnings.filter((warning) => warning.eventId === PREVIEW_ID) : [];
}

/** The warnings a live substitution would raise (kept for the two-tap and drag paths). */
export function previewSubstitution(input: {
  readonly log: readonly RecordedEvent[];
  readonly format: MatchFormat;
  readonly roster: readonly LiveRosterEntry[];
  readonly now: number;
  readonly outPlayerId: PlayerId;
  readonly inPlayerId: PlayerId;
}): readonly MatchWarning[] {
  const { outPlayerId, inPlayerId, ...rest } = input;
  return previewEvent({ ...rest, draft: { type: "substitution", outPlayerId, inPlayerId } });
}
