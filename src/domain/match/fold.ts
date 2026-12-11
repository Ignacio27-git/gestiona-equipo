import { assertNever } from "@/domain/match/events";
import {
  checkGoalAttribution,
  derivedMinute,
  isValidGoalMinute,
  type GoalEntry,
  type Score,
} from "@/domain/match/goals";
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
  /** Counted goals in canonical order; derived, never stored (D-34). */
  readonly goals: readonly GoalEntry[];
  readonly score: Score;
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
  lineupId: string | undefined;
  substitutions: number;
  /** Insertion order is the roster order: starters, bench, late additions. */
  roster: Map<PlayerId, RosterEntry>;
  readonly onField: Set<PlayerId>;
  lastTick: number;
  period: number;
  periodMs: number;
  periodStartId: string;
  readonly closed: ClosedPeriod[];
  readonly warnings: MatchWarning[];
  readonly goals: GoalEntry[];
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

function setLineup(state: FoldState, event: { id: string; starters: readonly PlayerId[]; bench: readonly PlayerId[] }): void {
  if (state.started) {
    state.warnings.push({ code: "lineup-after-start", eventId: event.id });
    return;
  }
  state.roster = new Map([...event.starters, ...event.bench].map((playerId) => [playerId, newEntry()]));
  state.starters = event.starters;
  state.lineupId = event.id;
}

/** Reports a lineup whose starters do not match the format; checked once, for the lineup that wins. */
function checkStartersCount(state: FoldState, format: MatchFormat): void {
  if (state.lineupId === undefined || state.starters.length === format.playersOnField) return;
  state.warnings.push({
    code: "starters-count",
    eventId: state.lineupId,
    expected: format.playersOnField,
    actual: state.starters.length,
  });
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

function warnIfOverLimit(state: FoldState, eventId: string, format: MatchFormat): void {
  const limit = format.substitutions.maxSubstitutions;
  if (limit.kind === "limited" && state.substitutions > limit.max) {
    state.warnings.push({ code: "max-substitutions", eventId, max: limit.max, count: state.substitutions });
  }
}

function hasLeftTheField(state: FoldState, playerId: PlayerId): boolean {
  return state.roster.get(playerId)?.stints.some((stint) => stint.out !== null) ?? false;
}

/** Brings a player in; a player who was not called up joins the called-up list at the end. */
function bringIn(state: FoldState, eventId: string, playerId: PlayerId, at: number, format: MatchFormat): void {
  if (state.onField.has(playerId)) {
    state.warnings.push({ code: "in-already-on-field", eventId });
    return;
  }
  if (!format.substitutions.reentry && hasLeftTheField(state, playerId)) {
    state.warnings.push({ code: "reentry", eventId });
  }
  const entry = state.roster.get(playerId);
  if (!entry?.calledUp) {
    state.warnings.push({ code: "in-not-called-up", eventId });
    addCalledUp(state, playerId);
  }
  takeField(state, playerId, at);
  if (state.onField.size > format.playersOnField) {
    state.warnings.push({
      code: "too-many-on-field",
      eventId,
      expected: format.playersOnField,
      actual: state.onField.size,
    });
  }
}

function substitute(
  state: FoldState,
  event: { id: string; at: number; outPlayerId: PlayerId; inPlayerId: PlayerId },
  format: MatchFormat,
): void {
  advance(state, event.at);
  state.substitutions += 1;
  warnIfOverLimit(state, event.id, format);
  if (state.onField.has(event.outPlayerId)) leaveField(state, event.outPlayerId, event.at);
  else state.warnings.push({ code: "out-not-on-field", eventId: event.id });
  bringIn(state, event.id, event.inPlayerId, event.at, format);
}

function addCalledUp(state: FoldState, playerId: PlayerId): void {
  const entry = state.roster.get(playerId);
  if (entry) entry.calledUp = true;
  else state.roster.set(playerId, newEntry());
}

/** Bench changes never move players on or off the field: that is what substitutions are for. */
function changeBench(state: FoldState, event: { id: string; playerId: PlayerId; type: "bench-player-added" | "bench-player-removed" }): void {
  if (state.onField.has(event.playerId)) {
    state.warnings.push({ code: "bench-player-on-field", eventId: event.id });
    return;
  }
  if (event.type === "bench-player-added") {
    addCalledUp(state, event.playerId);
    return;
  }
  const entry = state.roster.get(event.playerId);
  if (entry) entry.calledUp = false;
}

function startPeriod(state: FoldState, event: { id: string; at: number }, format: MatchFormat): void {
  if (isOpen(state)) {
    advance(state, event.at);
    closePeriod(state, format);
    state.warnings.push({ code: "period-state", eventId: event.id });
  }
  if (!state.started) {
    checkStartersCount(state, format);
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

type GoalEvent = Extract<ActiveEvent, { readonly type: "goal-scored" | "opponent-goal-scored" }>;

/** Period and minute of a goal: a valid manual minute wins, otherwise derived from the frozen or running clock. */
function goalMinute(
  state: FoldState,
  event: GoalEvent,
  format: MatchFormat,
): Pick<GoalEntry, "period" | "minute" | "minuteSource"> {
  const manual = event.minute;
  if (isValidGoalMinute(manual)) {
    if (manual.period > state.period || manual.period > format.periods) {
      state.warnings.push({
        code: "manual-minute-period",
        eventId: event.id,
        period: manual.period,
        currentPeriod: state.period,
        max: format.periods,
      });
    }
    return { period: manual.period, minute: manual.minute, minuteSource: "manual" };
  }
  if (manual !== undefined) state.warnings.push({ code: "manual-minute-ignored", eventId: event.id });
  return { period: state.period, minute: derivedMinute(state.periodMs), minuteSource: "derived" };
}

/**
 * Counts a goal at its place in canonical order. The clock always advances
 * first; then, in order: before the first start, broken attribution (ignored,
 * one warning each), minute, clock and scorer warnings.
 */
function recordGoal(state: FoldState, event: GoalEvent, format: MatchFormat): void {
  advance(state, event.at);
  if (!state.started) {
    state.warnings.push({ code: "goal-before-start", eventId: event.id });
    return;
  }
  if (event.type === "goal-scored" && checkGoalAttribution(event, event.id).length > 0) {
    state.warnings.push({ code: "goal-ignored", eventId: event.id });
    return;
  }
  const time = goalMinute(state, event, format);
  if (state.clock !== "running") state.warnings.push({ code: "clock-not-running", eventId: event.id });
  if (event.type === "opponent-goal-scored") {
    state.goals.push({ eventId: event.id, side: "opponent", scorer: null, opponentOwnGoal: false, ...time });
    return;
  }
  const opponentOwnGoal = event.opponentOwnGoal === true;
  const scorer = opponentOwnGoal ? null : (event.scorer ?? null);
  if (scorer !== null && !state.onField.has(scorer)) {
    state.warnings.push({ code: "scorer-not-on-field", eventId: event.id });
  }
  state.goals.push({ eventId: event.id, side: "own", scorer, opponentOwnGoal, ...time });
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
      setLineup(state, event);
      break;
    case "bench-player-added":
    case "bench-player-removed":
      changeBench(state, event);
      break;
    case "substitution":
      substitute(state, event, format);
      break;
    case "goal-scored":
    case "opponent-goal-scored":
      recordGoal(state, event, format);
      break;
    case "late-substitution":
      // Placement on played time arrives with the two-pass fold (batch 2); until then the event is inert.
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

function summarize(state: FoldState): Pick<FoldResult, "clock" | "periods" | "totalElapsedSeconds" | "goals" | "score"> {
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
    goals: state.goals,
    score: {
      own: state.goals.filter((goal) => goal.side === "own").length,
      opponent: state.goals.filter((goal) => goal.side === "opponent").length,
    },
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
    lineupId: undefined,
    substitutions: 0,
    roster: new Map(),
    onField: new Set(),
    lastTick: 0,
    period: 0,
    periodMs: 0,
    periodStartId: "",
    closed: [],
    warnings: [],
    goals: [],
  };
  for (const event of events) applyEvent(state, event, format);
  advance(state, now);
  if (!state.started) checkStartersCount(state, format);
  if (isOpen(state)) warnOverDuration(state, format);
  return { ...summarize(state), ...summarizePlayers(state), warnings: state.warnings };
}
