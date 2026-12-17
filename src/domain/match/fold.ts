import { apportionSeconds } from "@/domain/match/apportion-seconds";
import { assertNever } from "@/domain/match/events";
import {
  checkGoalAttribution,
  derivedMinute,
  isValidGoalMinute,
  type GoalEntry,
  type Score,
} from "@/domain/match/goals";
import { placeManualMinute, type Placement, type PeriodStart, type Timeline, type TimelineSegment } from "@/domain/match/place-manual-minute";
import type { PlayerId } from "@/domain/player";
import { applyTactic, layoutFromLineup, reconcileLayout, substituteInLayout, type SlotLayout } from "@/domain/match/slots";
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
  /**
   * Whole running seconds on the field per period, one entry per period started (zeros included). The entries
   * add up to `seconds` exactly: sub-second remainders go to the largest fractions, ties to the earlier period.
   */
  readonly periodSeconds: readonly number[];
  readonly stints: readonly Stint[];
}

export interface FoldResult {
  readonly clock: ClockSummary;
  readonly periods: readonly PeriodSummary[];
  readonly totalElapsedSeconds: number;
  /** Players currently called up: starters, then bench, then late additions. */
  readonly calledUp: readonly PlayerId[];
  /** The effective starters: the lineup's, edited by substitutions made before kickoff. */
  readonly starters: readonly PlayerId[];
  /** Who stands in which slot now (derived from the lineup pair and the tactical events); null for a legacy lineup. */
  readonly layout: SlotLayout | null;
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
  /** Running ms on the field per period, index = period number - 1 (shorter than the periods started when unplayed). */
  readonly periodMs: number[];
  calledUp: boolean;
  readonly stints: { in: number; out: number | null }[];
}

/** Mutable fold accumulator; everything is integer milliseconds until the output. */
interface FoldState {
  clock: ClockState;
  started: boolean;
  starters: readonly PlayerId[];
  layout: SlotLayout | null;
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
  /** Pass 1 only: collects the running segments and period starts of the clock. */
  readonly recorder: { readonly segments: TimelineSegment[]; readonly starts: Map<number, PeriodStart> } | undefined;
  /** Pass 2 only: the placement of every event carrying a manual minute, by event id. */
  readonly placements: ReadonlyMap<string, Placement>;
}

function floorSeconds(ms: number): number {
  return Math.floor(ms / 1000);
}

/** Adds the running time up to `t`. A `t` earlier than the last tick adds nothing. */
function advance(state: FoldState, t: number): void {
  if (state.clock !== "running") return;
  const from = state.lastTick;
  const delta = Math.max(0, t - from);
  state.periodMs += delta;
  state.lastTick = Math.max(from, t);
  if (delta > 0) state.recorder?.segments.push({ period: state.period, from, to: state.lastTick });
  for (const playerId of state.onField) {
    const entry = state.roster.get(playerId);
    if (!entry) continue;
    entry.ms += delta;
    const index = state.period - 1;
    entry.periodMs[index] = (entry.periodMs[index] ?? 0) + delta;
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
  return { ms: 0, periodMs: [], calledUp: true, stints: [] };
}

function setLineup(
  state: FoldState,
  event: Extract<ActiveEvent, { readonly type: "lineup-set" }>,
  format: MatchFormat,
): void {
  if (state.started) {
    state.warnings.push({ code: "lineup-after-start", eventId: event.id });
    return;
  }
  state.roster = new Map([...event.starters, ...event.bench].map((playerId) => [playerId, newEntry()]));
  state.starters = event.starters;
  const seeded = layoutFromLineup(event, format.playersOnField);
  state.layout = seeded === null ? null : reconcileLayout(seeded, event.starters, format.playersOnField);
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

interface Swap {
  readonly id: string;
  readonly outPlayerId: PlayerId;
  readonly inPlayerId: PlayerId;
}

/** The stint transition shared by live and late substitutions, applied at the instant `at`. */
function swapPlayers(state: FoldState, event: Swap, at: number, format: MatchFormat): void {
  state.substitutions += 1;
  warnIfOverLimit(state, event.id, format);
  if (state.onField.has(event.outPlayerId)) leaveField(state, event.outPlayerId, at);
  else state.warnings.push({ code: "out-not-on-field", eventId: event.id });
  bringIn(state, event.id, event.inPlayerId, at, format);
  state.layout = substituteInLayout(state.layout, event.outPlayerId, event.inPlayerId, [...state.onField], format.playersOnField);
}

/**
 * A substitution made before kickoff is a lineup edit (R-A5): the incoming player replaces the outgoing starter in the
 * effective starters and takes their slot. Nobody takes the field, no stint opens and it does not count as a substitution.
 */
function substituteBeforeKickoff(state: FoldState, event: Swap, format: MatchFormat): void {
  if (!state.starters.includes(event.outPlayerId)) {
    state.warnings.push({ code: "out-not-on-field", eventId: event.id });
    return;
  }
  if (state.starters.includes(event.inPlayerId)) {
    state.warnings.push({ code: "in-already-on-field", eventId: event.id });
    return;
  }
  if (!state.roster.get(event.inPlayerId)?.calledUp) {
    state.warnings.push({ code: "in-not-called-up", eventId: event.id });
    addCalledUp(state, event.inPlayerId);
  }
  state.starters = state.starters.map((playerId) => (playerId === event.outPlayerId ? event.inPlayerId : playerId));
  state.layout = substituteInLayout(state.layout, event.outPlayerId, event.inPlayerId, state.starters, format.playersOnField);
}

function substitute(state: FoldState, event: Swap & { at: number }, format: MatchFormat): void {
  if (!state.started) return substituteBeforeKickoff(state, event, format);
  advance(state, event.at);
  swapPlayers(state, event, event.at, format);
}

type LateSubstitution = Extract<ActiveEvent, { readonly type: "late-substitution" }>;

/**
 * A forgotten substitution lands at its placed instant (pass 2 folds in time order, so
 * `advance` has already credited every minute up to it). An inert placement (period beyond
 * the format or not played) changes nothing and does not count as a substitution; an
 * invalid stored minute is ignored the same way.
 */
function applyLateSubstitution(state: FoldState, event: LateSubstitution, format: MatchFormat): void {
  const placement = state.placements.get(event.id);
  if (placement === undefined) {
    state.warnings.push({ code: "manual-minute-ignored", eventId: event.id });
    return;
  }
  if (placement.kind === "inert") {
    state.warnings.push({ code: "late-substitution-period", eventId: event.id, period: event.minute.period, max: format.periods });
    return;
  }
  if (placement.kind === "clamped") {
    state.warnings.push({
      code: "late-substitution-clamped",
      eventId: event.id,
      period: event.minute.period,
      minute: event.minute.minute,
      playedSeconds: placement.playedSeconds,
    });
  }
  advance(state, placement.at);
  swapPlayers(state, event, placement.at, format);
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

function startPeriod(state: FoldState, event: { id: string; at: number; sequence: number }, format: MatchFormat): void {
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
  state.recorder?.starts.set(state.period, { at: event.at, sequence: event.sequence });
  state.periodMs = 0;
  state.periodStartId = event.id;
  state.clock = "running";
  state.lastTick = event.at;
  if (state.period > format.periods) {
    state.warnings.push({ code: "period-count", eventId: event.id, period: state.period, max: format.periods });
  }
}

type TacticEvent = Extract<ActiveEvent, { readonly type: "formation-changed" | "positions-swapped" | "player-moved" }>;

/** Tactical events only move players between slots: no clock, minutes, score or on-field change (R-A4). */
function applyTacticEvent(state: FoldState, event: TacticEvent, format: MatchFormat): void {
  const present = state.started ? [...state.onField] : state.starters;
  const outcome = applyTactic(state.layout, event, present, state.started, format.playersOnField);
  state.layout = outcome.layout;
  if (outcome.ignored !== null) state.warnings.push({ code: "tactic-ignored", eventId: event.id, reason: outcome.ignored });
}

type GoalEvent = Extract<ActiveEvent, { readonly type: "goal-scored" | "opponent-goal-scored" }>;

/** Period and minute of a goal: a valid manual minute is the label as entered, otherwise derived from the clock. */
function goalMinute(
  state: FoldState,
  event: GoalEvent,
): Pick<GoalEntry, "period" | "minute" | "minuteSource"> {
  const manual = event.minute;
  if (isValidGoalMinute(manual)) return { period: manual.period, minute: manual.minute, minuteSource: "manual" };
  if (manual !== undefined) state.warnings.push({ code: "manual-minute-ignored", eventId: event.id });
  return { period: state.period, minute: derivedMinute(state.periodMs), minuteSource: "derived" };
}

/**
 * Counts a goal at its place in canonical order. A goal with a valid manual minute was
 * placed on played time by pass 2 (decision 12): it is evaluated at that instant, never
 * warns `clock-not-running`, and an inert placement (period unplayed or beyond the format)
 * keeps its recorded position, warns `manual-minute-period` and skips the scorer check.
 * Otherwise the clock advances first, then, in order: before the first start, broken
 * attribution (ignored, one warning each), minute, clock and scorer warnings.
 */
function recordGoal(state: FoldState, event: GoalEvent, format: MatchFormat): void {
  const placement = isValidGoalMinute(event.minute) ? state.placements.get(event.id) : undefined;
  advance(state, placement !== undefined && placement.kind !== "inert" ? placement.at : event.at);
  if (!state.started) {
    state.warnings.push({ code: "goal-before-start", eventId: event.id });
    return;
  }
  if (event.type === "goal-scored" && checkGoalAttribution(event, event.id).length > 0) {
    state.warnings.push({ code: "goal-ignored", eventId: event.id });
    return;
  }
  const time = goalMinute(state, event);
  const inert = placement?.kind === "inert";
  if (inert && isValidGoalMinute(event.minute)) {
    state.warnings.push({
      code: "manual-minute-period",
      eventId: event.id,
      period: event.minute.period,
      currentPeriod: state.period,
      max: format.periods,
    });
  } else if (placement === undefined && state.clock !== "running") {
    state.warnings.push({ code: "clock-not-running", eventId: event.id });
  }
  if (event.type === "opponent-goal-scored") {
    state.goals.push({ eventId: event.id, side: "opponent", scorer: null, opponentOwnGoal: false, ...time });
    return;
  }
  const opponentOwnGoal = event.opponentOwnGoal === true;
  const scorer = opponentOwnGoal ? null : (event.scorer ?? null);
  if (!inert && scorer !== null && !state.onField.has(scorer)) {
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
      setLineup(state, event, format);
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
      applyLateSubstitution(state, event, format);
      break;
    case "formation-changed":
    case "positions-swapped":
    case "player-moved":
      applyTacticEvent(state, event, format);
      break;
    default:
      return assertNever(event);
  }
}

function summarizePlayers(state: FoldState): Pick<FoldResult, "calledUp" | "starters" | "layout" | "onField" | "players"> {
  const entries = [...state.roster.entries()];
  return {
    calledUp: entries.filter(([, entry]) => entry.calledUp).map(([playerId]) => playerId),
    starters: state.starters,
    layout: state.layout,
    onField: [...state.onField],
    players: entries
      .filter(([, entry]) => entry.calledUp || entry.stints.length > 0)
      .map(([playerId, entry]) => ({
        playerId,
        seconds: floorSeconds(entry.ms),
        periodSeconds: apportionSeconds(Array.from({ length: state.period }, (_, index) => entry.periodMs[index] ?? 0)),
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

const CLOCK_TYPES: ReadonlySet<ActiveEvent["type"]> = new Set([
  "period-started",
  "clock-paused",
  "clock-resumed",
  "period-ended",
  "period-reopened",
]);

function newState(
  recorder: FoldState["recorder"],
  placements: ReadonlyMap<string, Placement>,
): FoldState {
  return {
    clock: "not-started",
    started: false,
    starters: [],
    layout: null,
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
    recorder,
    placements,
  };
}

/**
 * Pass 1: folds only the clock events (so the clock keeps its one set of rules) and records
 * the running segments and period starts. Its warnings and players are discarded (AD3).
 */
function clockTimeline(events: readonly ActiveEvent[], format: MatchFormat, now: number): Timeline {
  const recorder = { segments: [] as TimelineSegment[], starts: new Map<number, PeriodStart>() };
  const state = newState(recorder, new Map());
  for (const event of events) if (CLOCK_TYPES.has(event.type)) applyEvent(state, event, format);
  advance(state, now);
  return recorder;
}

/** The manual minute that places an event on played time, when it carries one. */
function manualMinuteOf(event: ActiveEvent): unknown {
  return event.type === "late-substitution" || event.type === "goal-scored" || event.type === "opponent-goal-scored"
    ? event.minute
    : undefined;
}

interface Slot {
  readonly event: ActiveEvent;
  readonly index: number;
  readonly placed: boolean;
  readonly time: number;
  readonly key: number;
}

/**
 * Pass 2 order (AD6): (placed instant, max(sequence, sequence of its period start), non-placed
 * before placed, sequence). A placed event stored before its period started lands after it.
 */
function mergeByPlacement(
  events: readonly ActiveEvent[],
  timeline: Timeline,
  format: MatchFormat,
): { readonly merged: readonly ActiveEvent[]; readonly placements: ReadonlyMap<string, Placement> } {
  const placements = new Map<string, Placement>();
  const slots: Slot[] = events.map((event, index) => {
    const minute = manualMinuteOf(event);
    if (minute === undefined || !isValidGoalMinute(minute)) {
      return { event, index, placed: false, time: event.at, key: event.sequence };
    }
    const placement = placeManualMinute(timeline, minute, format);
    placements.set(event.id, placement);
    if (placement.kind === "inert") return { event, index, placed: false, time: event.at, key: event.sequence };
    const periodStart = timeline.starts.get(minute.period)?.sequence ?? 0;
    return { event, index, placed: true, time: placement.at, key: Math.max(event.sequence, periodStart) };
  });
  if (!slots.some((slot) => slot.placed)) return { merged: events, placements };
  slots.sort(
    (a, b) => a.time - b.time || a.key - b.key || Number(a.placed) - Number(b.placed) || a.event.sequence - b.event.sequence || a.index - b.index,
  );
  return { merged: slots.map((slot) => slot.event), placements };
}

/**
 * Two passes over the effective, canonically ordered events: the clock first, then every
 * event in time order with the manual-minute events placed on played time. `now` only
 * closes the running segment of an open period: a closed log never reads it.
 */
export function foldMatch(events: readonly ActiveEvent[], format: MatchFormat, now: number): FoldResult {
  const timeline = clockTimeline(events, format, now);
  const { merged, placements } = mergeByPlacement(events, timeline, format);
  const state = newState(undefined, placements);
  for (const event of merged) applyEvent(state, event, format);
  advance(state, now);
  if (!state.started) checkStartersCount(state, format);
  if (isOpen(state)) warnOverDuration(state, format);
  return { ...summarize(state), ...summarizePlayers(state), warnings: state.warnings };
}
