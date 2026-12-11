import type { ManualMinute } from "@/domain/match/events";
import type { MatchFormat } from "@/domain/team";

/** One running spell of a period, in epoch-ms event instants. */
export interface TimelineSegment {
  readonly period: number;
  readonly from: number;
  readonly to: number;
}

/** Where a period started: its instant and the store sequence of its `period-started`. */
export interface PeriodStart {
  readonly at: number;
  readonly sequence: number;
}

/** The clock of a match as data: running segments per period and the start of each period. */
export interface Timeline {
  readonly segments: readonly TimelineSegment[];
  readonly starts: ReadonlyMap<number, PeriodStart>;
}

export type Placement =
  | { readonly kind: "exact"; readonly at: number; readonly playedSeconds: number }
  | { readonly kind: "clamped"; readonly at: number; readonly playedSeconds: number }
  | { readonly kind: "inert" };

/**
 * Maps a manual `{period, minute}` to an epoch instant on the played-time axis:
 * `(minute - 1) * 60 s` of RUNNING time inside the period, so pauses never
 * shift it. A minute beyond the played time clamps to the end of the last
 * running segment (an open period's last segment ends at the projection
 * instant). A period beyond the format or never started is inert.
 */
export function placeManualMinute(timeline: Timeline, minute: ManualMinute, format: MatchFormat): Placement {
  const start = timeline.starts.get(minute.period);
  if (minute.period > format.periods || start === undefined) return { kind: "inert" };

  const segments = timeline.segments.filter((segment) => segment.period === minute.period);
  const playedMs = segments.reduce((sum, segment) => sum + (segment.to - segment.from), 0);
  const offsetMs = (minute.minute - 1) * 60_000;
  const lastEnd = segments.at(-1)?.to ?? start.at;

  if (offsetMs > playedMs) return { kind: "clamped", at: lastEnd, playedSeconds: Math.floor(playedMs / 1000) };

  let remaining = offsetMs;
  for (const segment of segments) {
    const length = segment.to - segment.from;
    if (remaining <= length) return { kind: "exact", at: segment.from + remaining, playedSeconds: Math.floor(offsetMs / 1000) };
    remaining -= length;
  }
  return { kind: "exact", at: start.at, playedSeconds: 0 };
}
