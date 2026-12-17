import {
  fairShareSeconds,
  floorMinutes,
  isOwed,
  orderByLeastPlayed,
  projectMatch,
  type ClockState,
  type EventId,
  type MatchEventType,
  type MatchWarning,
  type PlayerMinutes,
  type RecordedEvent,
  type Score,
} from "@/domain/match";
import { defaultFormationFor, findFormation, formationsFor, remapToFormation, type FormationId, type LineupSlot } from "@/domain/formation";
import type { GuestPlayer, Player, PlayerId, Position } from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import { ok, type Result } from "@/domain/shared/result";
import type { MatchFormat } from "@/domain/team";

import { correctionEntries, undoablePeriodEnd } from "./event-allowlist";

/** Name shown for an id in the log that the roster cannot resolve. */
const UNKNOWN_PLAYER_NAME = "Jugador";

/** One person the console can show: a player of the team or a guest of the match. */
export interface LiveRosterEntry {
  readonly id: PlayerId;
  readonly name: string;
  readonly number: number | null;
  readonly goalkeeper: boolean;
  /** The player's position (D-08), when set; guests have none. */
  readonly position?: Position;
  /** A guest of this match (not part of the squad): the scorer picker lists guests apart. */
  readonly guest: boolean;
}

/**
 * The people of a match, by id: the squad (active, then archived ones who may still be in a lineup) with the shirt
 * number of the match's kit, then the match's guests with their own number.
 */
export function liveRoster(input: {
  readonly kitId: string | null;
  readonly players: readonly Player[];
  readonly archivedPlayers: readonly Player[];
  readonly guests: readonly GuestPlayer[];
}): LiveRosterEntry[] {
  const fromPlayer = (player: Player): LiveRosterEntry => ({
    id: player.id,
    name: player.name,
    number: input.kitId === null ? null : (player.shirtNumbers[input.kitId] ?? null),
    goalkeeper: player.position === "GK",
    ...(player.position === undefined ? {} : { position: player.position }),
    guest: false,
  });
  const fromGuest = (guest: GuestPlayer): LiveRosterEntry => ({
    id: guest.id,
    name: guest.name,
    number: guest.shirtNumber ?? null,
    goalkeeper: false,
    guest: true,
  });
  return [...input.players.map(fromPlayer), ...input.archivedPlayers.map(fromPlayer), ...input.guests.map(fromGuest)];
}

export interface LiveRow extends LiveRosterEntry {
  /** Time on the field so far, whole seconds. */
  readonly seconds: number;
  /** Whole minutes played (`floorMinutes`). */
  readonly minutes: number;
  /** Whole minutes played minus the rounded fair share: negative means owed time. */
  readonly delta: number;
  readonly owed: boolean;
}

export interface LiveClock {
  /** Current or last period, 0 before kickoff. */
  readonly period: number;
  readonly state: ClockState;
  readonly elapsedSeconds: number;
  /** Periods of the frozen format. */
  readonly periods: number;
  /** Nominal length of one period of the frozen format. */
  readonly periodSeconds: number;
}

/** A person named by a correctable event, with the role they play in it. */
export interface CorrectionPlayer {
  readonly role: "scorer" | "out" | "in" | "first" | "second" | "moved";
  readonly id: PlayerId;
  readonly name: string;
}

/**
 * One line of the corrections list: a goal, rival goal, substitution or late substitution, voided ones included.
 * `voidTargetId` is the void to void again to restore it (null while the event is effective). `minute` is the label
 * shown for it: the entered one, or the clock-derived one of a goal; null for a live substitution.
 */
export interface CorrectionEntry {
  readonly eventId: EventId;
  readonly type: MatchEventType;
  readonly players: readonly CorrectionPlayer[];
  readonly opponentOwnGoal: boolean;
  /** Name of the formation a formation change moves to (for example "2-3-1"); null for any other event. */
  readonly formationName: string | null;
  /** Role of the slot a player moves to; null for any other event. */
  readonly slotRole: Position | null;
  readonly minute: { readonly period: number; readonly minute: number } | null;
  readonly voided: boolean;
  readonly voidTargetId: EventId | null;
}

/**
 * The pitch layout the console draws: who stands in each slot of which formation. `derived` is true for a legacy
 * lineup (no stored pair), whose layout is computed from the default formation and the positions, not stored.
 */
export interface LiveFormation {
  readonly formationId: FormationId;
  readonly slots: readonly LineupSlot[];
  readonly derived: boolean;
}

/** What the console should offer next: the lineup, a kickoff (or the next period), play, or nothing (implicit end). */
export type LiveStep = "lineup" | "start" | "play" | "ended";

/** The formation and slot placement of the current lineup (step 2.3). */
export interface LiveLineupFormation {
  readonly formationId: FormationId;
  readonly slots: readonly LineupSlot[];
}

export interface LiveView {
  readonly clock: LiveClock;
  readonly score: Score;
  /** On the field (before kickoff: the starters of the lineup). */
  readonly pitch: readonly LiveRow[];
  /** Called up and off the field, least played first. */
  readonly bench: readonly LiveRow[];
  /** Everybody called up (and anybody who played), in called-up order. */
  readonly table: readonly LiveRow[];
  readonly warnings: readonly MatchWarning[];
  readonly next: LiveStep;
  /** The period end an Undo may void right now, or null. */
  readonly undoablePeriodEnd: EventId | null;
  /** Correctable events in canonical order, with their void state (step 1.9). */
  readonly corrections: readonly CorrectionEntry[];
  /** Goals, late substitutions and voids may be entered: a period has started (also after the end). */
  readonly canCorrect: boolean;
  /** The current lineup's formation pair, or null for no lineup or a legacy-shaped one. */
  readonly lineupFormation: LiveLineupFormation | null;
  /** Who stands where right now (before kickoff: the effective starters), or null with no lineup or no formation to derive. */
  readonly formation: LiveFormation | null;
}

/** The last period of the format has ended: the console offers nothing more and the minutes report may be built. */
export function isMatchOver(state: ClockState, period: number, format: MatchFormat): boolean {
  return state === "ended" && period >= format.periods;
}

function nextStep(state: ClockState, period: number, format: MatchFormat, hasLineup: boolean): LiveStep {
  if (state === "running" || state === "paused") return "play";
  if (state === "ended") return isMatchOver(state, period, format) ? "ended" : "start";
  return hasLineup ? "start" : "lineup";
}

/** Clock-derived goal labels of events that a void currently hides (the projection skips them). */
function hiddenGoalMinutes(
  log: readonly RecordedEvent[],
  format: MatchFormat,
  now: number,
  hidden: readonly string[],
): ReadonlyMap<EventId, { period: number; minute: number }> {
  if (hidden.length === 0) return new Map();
  const voidIds = new Set(log.flatMap((event) => (event.type === "void" && hidden.includes(event.targetId) ? [event.id] : [])));
  const restored = projectMatch(
    log.filter((event) => !voidIds.has(event.id)),
    format,
    now,
  );
  if (!restored.ok) return new Map();
  return new Map(restored.value.goals.map((goal) => [goal.eventId, { period: goal.period, minute: goal.minute }]));
}

/** The role of a slot id; slot ids keep their role across the formations of a format, so any catalog entry will do. */
function slotRole(slotId: string, playersOnField: number): Position | null {
  for (const formation of formationsFor(playersOnField)) {
    const slot = formation.slots.find((candidate) => candidate.id === slotId);
    if (slot !== undefined) return slot.role;
  }
  return null;
}

/**
 * The layout of the pitch: the projection's own, or for a legacy lineup (no pair, unknown formation) the default
 * formation of the format filled with the players on the field by their position (goalkeeper into goal).
 */
function liveFormation(
  layout: { readonly formationId: FormationId; readonly slots: readonly LineupSlot[] } | null,
  pitch: readonly LiveRow[],
  playersOnField: number,
  positions: ReadonlyMap<PlayerId, Position | undefined>,
): LiveFormation | null {
  if (layout !== null) return { formationId: layout.formationId, slots: layout.slots, derived: false };
  const target = defaultFormationFor(playersOnField);
  if (target === undefined || pitch.length === 0) return null;
  const placed = remapToFormation(
    target,
    pitch.map((entry) => ({ playerId: entry.id, role: entry.goalkeeper ? "GK" : (positions.get(entry.id) ?? null) })),
  );
  return { formationId: target.id, slots: placed.slots, derived: true };
}

/**
 * The pure view model of a live match (D-24): `projectMatch` over the log with the frozen format and an injected
 * `now`, joined with the roster. Total over any log the store holds: only a structurally broken log or clock is an
 * error. Client safe: the console re-runs it on every tick.
 */
export function buildLiveView(input: {
  readonly log: readonly RecordedEvent[];
  readonly format: MatchFormat;
  readonly roster: readonly LiveRosterEntry[];
  readonly now: number;
}): Result<LiveView, FieldError[]> {
  const { log, format, roster, now } = input;
  const projected = projectMatch(log, format, now);
  if (!projected.ok) return projected;
  const projection = projected.value;

  const byId = new Map(roster.map((entry) => [entry.id, entry]));
  const fair = fairShareSeconds(projection.totalElapsedSeconds, format.playersOnField, projection.calledUp.length);
  const fairMinutes = Math.round(fair / 60);
  const row = ({ playerId, seconds }: PlayerMinutes): LiveRow => {
    const entry = byId.get(playerId);
    const minutes = floorMinutes(seconds);
    return {
      id: playerId,
      name: entry?.name ?? UNKNOWN_PLAYER_NAME,
      number: entry?.number ?? null,
      goalkeeper: entry?.goalkeeper ?? false,
      guest: entry?.guest ?? false,
      seconds,
      minutes,
      delta: minutes - fairMinutes,
      owed: isOwed(seconds, fair),
    };
  };

  const table = projection.players.map(row);
  const lineup = log.findLast((event) => event.type === "lineup-set");
  const notStarted = projection.clock.state === "not-started";
  const onFieldIds = new Set<PlayerId>(notStarted ? projection.starters : projection.onField);
  const called = new Set(projection.calledUp);
  const entryName = (id: PlayerId) => byId.get(id)?.name ?? UNKNOWN_PLAYER_NAME;
  const stored = new Map(log.map((event) => [event.id, event]));
  const counted = new Map(projection.goals.map((goal) => [goal.eventId, { period: goal.period, minute: goal.minute }]));
  const bases = correctionEntries(log);
  const hiddenLabels = hiddenGoalMinutes(
    log,
    format,
    now,
    bases.filter((base) => base.voided && !counted.has(base.eventId)).map((base) => base.eventId),
  );
  const corrections = bases.map((base): CorrectionEntry => {
    const event = stored.get(base.eventId);
    const named = (role: CorrectionPlayer["role"], id: PlayerId): CorrectionPlayer => ({ role, id, name: entryName(id) });
    const players: CorrectionPlayer[] = [];
    let minute: CorrectionEntry["minute"] = null;
    if (event?.type === "goal-scored" && event.scorer !== undefined) players.push(named("scorer", event.scorer));
    if (event?.type === "substitution" || event?.type === "late-substitution") {
      players.push(named("out", event.outPlayerId), named("in", event.inPlayerId));
    }
    if (event?.type === "positions-swapped") players.push(named("first", event.firstPlayerId), named("second", event.secondPlayerId));
    if (event?.type === "player-moved") players.push(named("moved", event.playerId));
    if (event?.type === "late-substitution") minute = event.minute;
    if (event?.type === "goal-scored" || event?.type === "opponent-goal-scored") {
      minute = event.minute ?? counted.get(base.eventId) ?? hiddenLabels.get(base.eventId) ?? null;
    }
    return {
      ...base,
      players,
      opponentOwnGoal: event?.type === "goal-scored" && event.opponentOwnGoal === true,
      formationName: event?.type === "formation-changed" ? (findFormation(event.formationId, format.playersOnField)?.name ?? null) : null,
      slotRole: event?.type === "player-moved" ? slotRole(event.slotId, format.playersOnField) : null,
      minute,
    };
  });
  const pitch = table.filter((entry) => onFieldIds.has(entry.id));
  const bench = orderByLeastPlayed(table.filter((entry) => called.has(entry.id) && !onFieldIds.has(entry.id)));

  return ok({
    clock: {
      period: projection.clock.period,
      state: projection.clock.state,
      elapsedSeconds: projection.clock.elapsedSeconds,
      periods: format.periods,
      periodSeconds: format.periodMinutes * 60,
    },
    score: projection.score,
    pitch,
    bench,
    table,
    warnings: projection.warnings,
    next: nextStep(projection.clock.state, projection.clock.period, format, lineup !== undefined),
    undoablePeriodEnd: undoablePeriodEnd(log),
    corrections,
    canCorrect: projection.clock.state !== "not-started",
    lineupFormation:
      lineup?.type === "lineup-set" && lineup.formationId !== undefined && lineup.slots !== undefined
        ? { formationId: lineup.formationId, slots: lineup.slots }
        : null,
    formation: liveFormation(projection.layout, pitch, format.playersOnField, new Map(roster.map((entry) => [entry.id, entry.position]))),
  });
}
