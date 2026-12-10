import { assertNever } from "@/domain/match/events";
import type { ActiveEvent } from "@/domain/match/resolve-voids";
import type { MatchWarning } from "@/domain/match/warnings";
import type { MatchFormat } from "@/domain/team";

export type ClockState = "not-started" | "running" | "paused" | "ended";

export interface ClockSummary {
  /** Number of the current (or last) period; 0 before the first start. */
  readonly period: number;
  readonly state: ClockState;
  /** Elapsed seconds of that period, running time only. */
  readonly elapsedSeconds: number;
}

export interface PeriodSummary {
  readonly number: number;
  readonly elapsedSeconds: number;
  readonly ended: boolean;
}

export interface FoldResult {
  readonly clock: ClockSummary;
  readonly periods: readonly PeriodSummary[];
  readonly totalElapsedSeconds: number;
  readonly warnings: readonly MatchWarning[];
}

interface ClosedPeriod {
  readonly number: number;
  readonly ms: number;
}

/** Mutable fold accumulator; everything is integer milliseconds until the output. */
interface FoldState {
  clock: ClockState;
  lastTick: number;
  period: number;
  periodMs: number;
  periodStartId: string;
  readonly closed: ClosedPeriod[];
  readonly warnings: MatchWarning[];
}

function floorSeconds(ms: number): number {
  return Math.floor(ms / 1000);
}

/** Adds the running time up to `t`. A `t` earlier than the last tick adds nothing. */
function advance(state: FoldState, t: number): void {
  if (state.clock !== "running") return;
  state.periodMs += Math.max(0, t - state.lastTick);
  state.lastTick = Math.max(state.lastTick, t);
}

function warnOverDuration(state: FoldState, format: MatchFormat): void {
  const limitSeconds = format.periodMinutes * 60;
  if (state.periodMs > limitSeconds * 1000) {
    state.warnings.push({
      code: "period-over-duration",
      eventId: state.periodStartId,
      period: state.period,
      limitSeconds,
    });
  }
}

function closePeriod(state: FoldState, format: MatchFormat): void {
  state.closed.push({ number: state.period, ms: state.periodMs });
  state.clock = "ended";
  warnOverDuration(state, format);
}

function isOpen(state: FoldState): boolean {
  return state.clock === "running" || state.clock === "paused";
}

function startPeriod(state: FoldState, event: { id: string; at: number }, format: MatchFormat): void {
  if (isOpen(state)) {
    advance(state, event.at);
    closePeriod(state, format);
    state.warnings.push({ code: "period-state", eventId: event.id });
  }
  state.period += 1;
  state.periodMs = 0;
  state.periodStartId = event.id;
  state.clock = "running";
  state.lastTick = event.at;
  if (state.period > format.periods) {
    state.warnings.push({ code: "period-count", eventId: event.id, period: state.period, max: format.periods });
  }
}

function ignoreTransition(state: FoldState, eventId: string): void {
  state.warnings.push({ code: "period-state", eventId });
}

function applyEvent(state: FoldState, event: ActiveEvent, format: MatchFormat): void {
  switch (event.type) {
    case "period-started":
      startPeriod(state, event, format);
      break;
    case "clock-paused":
      if (state.clock !== "running") return ignoreTransition(state, event.id);
      advance(state, event.at);
      state.clock = "paused";
      break;
    case "clock-resumed":
      if (state.clock !== "paused") return ignoreTransition(state, event.id);
      state.clock = "running";
      state.lastTick = event.at;
      break;
    case "period-ended":
      if (!isOpen(state)) return ignoreTransition(state, event.id);
      advance(state, event.at);
      closePeriod(state, format);
      break;
    case "period-reopened":
      // Undo of a period end: the gap since the end instant is not counted until an explicit resume.
      advance(state, event.at);
      if (isOpen(state)) state.clock = "paused";
      break;
    case "lineup-set":
    case "bench-player-added":
    case "bench-player-removed":
    case "substitution":
      break;
    default:
      return assertNever(event);
  }
}

function summarize(state: FoldState): Pick<FoldResult, "clock" | "periods" | "totalElapsedSeconds"> {
  const periods: PeriodSummary[] = state.closed.map(({ number, ms }) => ({
    number,
    elapsedSeconds: floorSeconds(ms),
    ended: true,
  }));
  if (isOpen(state)) periods.push({ number: state.period, elapsedSeconds: floorSeconds(state.periodMs), ended: false });
  const totalMs = state.closed.reduce((sum, { ms }) => sum + ms, 0) + (isOpen(state) ? state.periodMs : 0);
  const current = state.clock === "ended" ? (state.closed.at(-1)?.ms ?? 0) : state.periodMs;
  return {
    clock: { period: state.period, state: state.clock, elapsedSeconds: floorSeconds(current) },
    periods,
    totalElapsedSeconds: floorSeconds(totalMs),
  };
}

/**
 * Single pass over the effective, canonically ordered events. `now` only
 * closes the running segment of an open period: a closed log never reads it.
 */
export function foldMatch(events: readonly ActiveEvent[], format: MatchFormat, now: number): FoldResult {
  const state: FoldState = {
    clock: "not-started",
    lastTick: 0,
    period: 0,
    periodMs: 0,
    periodStartId: "",
    closed: [],
    warnings: [],
  };
  for (const event of events) applyEvent(state, event, format);
  advance(state, now);
  if (isOpen(state)) warnOverDuration(state, format);
  return { ...summarize(state), warnings: state.warnings };
}
