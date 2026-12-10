import { assertNever } from "@/domain/match/events";
import type { PlayerId } from "@/domain/player";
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

/** One spell on the field, in epoch-ms event instants; `out` is null while still playing. */
export interface Stint {
  readonly in: number;
  readonly out: number | null;
}

export interface PlayerMinutes {
  readonly playerId: PlayerId;
  readonly seconds: number;
  readonly stints: readonly Stint[];
}

export interface FoldResult {
  readonly clock: ClockSummary;
  readonly periods: readonly PeriodSummary[];
  readonly totalElapsedSeconds: number;
  /** Players currently called up: starters, then bench, then late additions. */
  readonly calledUp: readonly PlayerId[];
  readonly onField: readonly PlayerId[];
  /** Called-up players, plus removed players who already played, in roster order. */
  readonly players: readonly PlayerMinutes[];
  readonly warnings: readonly MatchWarning[];
}

interface ClosedPeriod {
  readonly number: number;
  readonly ms: number;
}

interface RosterEntry {
  ms: number;
  calledUp: boolean;
  readonly stints: { in: number; out: number | null }[];
}

/** Mutable fold accumulator; everything is integer milliseconds until the output. */
interface FoldState {
  clock: ClockState;
  started: boolean;
  starters: readonly PlayerId[];
  /** Insertion order is the roster order: starters, bench, late additions. */
  roster: Map<PlayerId, RosterEntry>;
  readonly onField: Set<PlayerId>;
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
  const delta = Math.max(0, t - state.lastTick);
  state.periodMs += delta;
  state.lastTick = Math.max(state.lastTick, t);
  for (const playerId of state.onField) {
    const entry = state.roster.get(playerId);
    if (entry) entry.ms += delta;
  }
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

function newEntry(): RosterEntry {
  return { ms: 0, calledUp: true, stints: [] };
}

function setLineup(state: FoldState, starters: readonly PlayerId[], bench: readonly PlayerId[]): void {
  state.roster = new Map([...starters, ...bench].map((playerId) => [playerId, newEntry()]));
  state.starters = starters;
}

function takeField(state: FoldState, playerId: PlayerId, at: number): void {
  state.onField.add(playerId);
  state.roster.get(playerId)?.stints.push({ in: at, out: null });
}

function leaveField(state: FoldState, playerId: PlayerId, at: number): void {
  state.onField.delete(playerId);
  const open = state.roster.get(playerId)?.stints.find((stint) => stint.out === null);
  if (open) open.out = at;
}

function substitute(state: FoldState, event: { at: number; outPlayerId: PlayerId; inPlayerId: PlayerId }): void {
  advance(state, event.at);
  leaveField(state, event.outPlayerId, event.at);
  if (!state.onField.has(event.inPlayerId)) takeField(state, event.inPlayerId, event.at);
}

function addBenchPlayer(state: FoldState, playerId: PlayerId): void {
  const entry = state.roster.get(playerId);
  if (entry) entry.calledUp = true;
  else state.roster.set(playerId, newEntry());
}

function removeBenchPlayer(state: FoldState, playerId: PlayerId): void {
  const entry = state.roster.get(playerId);
  if (entry) entry.calledUp = false;
}

function startPeriod(state: FoldState, event: { id: string; at: number }, format: MatchFormat): void {
  if (isOpen(state)) {
    advance(state, event.at);
    closePeriod(state, format);
    state.warnings.push({ code: "period-state", eventId: event.id });
  }
  if (!state.started) {
    state.started = true;
    for (const playerId of state.starters) takeField(state, playerId, event.at);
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
      setLineup(state, event.starters, event.bench);
      break;
    case "bench-player-added":
      addBenchPlayer(state, event.playerId);
      break;
    case "bench-player-removed":
      removeBenchPlayer(state, event.playerId);
      break;
    case "substitution":
      substitute(state, event);
      break;
    default:
      return assertNever(event);
  }
}

function summarizePlayers(state: FoldState): Pick<FoldResult, "calledUp" | "onField" | "players"> {
  const entries = [...state.roster.entries()];
  return {
    calledUp: entries.filter(([, entry]) => entry.calledUp).map(([playerId]) => playerId),
    onField: [...state.onField],
    players: entries
      .filter(([, entry]) => entry.calledUp || entry.stints.length > 0)
      .map(([playerId, entry]) => ({
        playerId,
        seconds: floorSeconds(entry.ms),
        stints: entry.stints.map((stint) => ({ ...stint })),
      })),
  };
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
    started: false,
    starters: [],
    roster: new Map(),
    onField: new Set(),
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
  return { ...summarize(state), ...summarizePlayers(state), warnings: state.warnings };
}
