import {
  fairShareSeconds,
  floorMinutes,
  isOwed,
  orderByLeastPlayed,
  projectMatch,
  type ClockState,
  type EventId,
  type MatchWarning,
  type PlayerMinutes,
  type RecordedEvent,
  type Score,
} from "@/domain/match";
import type { GuestPlayer, Player, PlayerId } from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import { ok, type Result } from "@/domain/shared/result";
import type { MatchFormat } from "@/domain/team";

import { undoablePeriodEnd } from "./event-allowlist";

/** Name shown for an id in the log that the roster cannot resolve. */
const UNKNOWN_PLAYER_NAME = "Jugador";

/** One person the console can show: a player of the team or a guest of the match. */
export interface LiveRosterEntry {
  readonly id: PlayerId;
  readonly name: string;
  readonly number: number | null;
  readonly goalkeeper: boolean;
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
  });
  const fromGuest = (guest: GuestPlayer): LiveRosterEntry => ({
    id: guest.id,
    name: guest.name,
    number: guest.shirtNumber ?? null,
    goalkeeper: false,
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

/** What the console should offer next: the lineup, a kickoff (or the next period), play, or nothing (implicit end). */
export type LiveStep = "lineup" | "start" | "play" | "ended";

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
}

function nextStep(state: ClockState, period: number, format: MatchFormat, hasLineup: boolean): LiveStep {
  if (state === "running" || state === "paused") return "play";
  if (state === "ended") return period >= format.periods ? "ended" : "start";
  return hasLineup ? "start" : "lineup";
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
      seconds,
      minutes,
      delta: minutes - fairMinutes,
      owed: isOwed(seconds, fair),
    };
  };

  const table = projection.players.map(row);
  const lineup = log.findLast((event) => event.type === "lineup-set");
  const notStarted = projection.clock.state === "not-started";
  const onFieldIds = new Set<PlayerId>(notStarted && lineup?.type === "lineup-set" ? lineup.starters : projection.onField);
  const called = new Set(projection.calledUp);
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
  });
}
