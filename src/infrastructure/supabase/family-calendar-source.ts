import "server-only";

import type {
  FamilyCalendarData,
  FamilyCalendarSource,
  FamilyGuest,
  FamilyMatchData,
  FamilySquadMember,
} from "@/application/family/ports";
import type { RecordedEvent } from "@/domain/match";
import { validateMatchFormat, type MatchFormat } from "@/domain/team";

import type { AnonClient } from "./anon-client";

const MALFORMED = "Malformed family calendar";

function text(value: unknown): string {
  if (typeof value !== "string") throw new Error(MALFORMED);
  return value;
}

function textOrNull(value: unknown): string | null {
  return value === null ? null : text(value);
}

function instantOrNull(value: unknown): number | null {
  if (value === null) return null;
  const instant = Date.parse(text(value));
  if (Number.isNaN(instant)) throw new Error(MALFORMED);
  return instant;
}

function roundOrNull(value: unknown): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) throw new Error(MALFORMED);
  return value;
}

/** The database's own position is the id, zero-padded so that the domain's text tie-break keeps that order. */
const ordinal = (index: number): string => String(index).padStart(6, "0");

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(MALFORMED);
  return value as Record<string, unknown>;
}

function list(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error(MALFORMED);
  return value;
}

function integer(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new Error(MALFORMED);
  return value;
}

function parseFormat(value: unknown): MatchFormat {
  const raw = record(value);
  // The domain validator reads fields off the object it is handed, which is checked to be an object above.
  const checked = validateMatchFormat(raw as unknown as MatchFormat);
  if (!checked.ok) throw new Error(MALFORMED);
  return checked.value;
}

function parseMinute(value: unknown): { period: number; minute: number } {
  const raw = record(value);
  return { period: integer(raw.period), minute: integer(raw.minute) };
}

/**
 * Rebuilds one event key by key from the whitelist of the RPC. Any other type, or a missing or mistyped key, is a
 * malformed document: a lineup, substitution or unknown type must never reach the family page, not even by accident.
 */
function toEvent(raw: unknown): RecordedEvent {
  const row = record(raw);
  const event = record(row.event);
  const base = { sequence: integer(row.sequence), id: text(event.id), at: integer(event.at) };
  switch (event.type) {
    case "period-started":
    case "clock-paused":
    case "clock-resumed":
    case "period-ended":
      return { ...base, type: event.type };
    case "goal-scored":
      return {
        ...base,
        type: "goal-scored",
        ...(event.scorer === undefined ? {} : { scorer: text(event.scorer) }),
        ...(event.opponentOwnGoal === undefined ? {} : { opponentOwnGoal: flag(event.opponentOwnGoal) }),
        ...(event.minute === undefined ? {} : { minute: parseMinute(event.minute) }),
      };
    case "opponent-goal-scored":
      return { ...base, type: "opponent-goal-scored", ...(event.minute === undefined ? {} : { minute: parseMinute(event.minute) }) };
    case "void":
      return { ...base, type: "void", targetId: text(event.targetId) };
    default:
      throw new Error(MALFORMED);
  }
}

function flag(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error(MALFORMED);
  return value;
}

function toGuest(raw: unknown): FamilyGuest {
  const row = record(raw);
  return { id: text(row.id), name: text(row.name) };
}

function toMember(raw: unknown): FamilySquadMember {
  const row = record(raw);
  return { id: text(row.id), name: text(row.name), numbers: list(row.numbers).map(integer) };
}

/** The log part of a match: its format, whitelisted events and guests. Any fault makes the whole part unreadable. */
function toLog(row: Record<string, unknown>): Pick<FamilyMatchData, "format" | "events" | "guests"> {
  try {
    return { format: parseFormat(row.format), events: list(row.events).map(toEvent), guests: list(row.guests).map(toGuest) };
  } catch {
    return { format: null, events: null, guests: [] };
  }
}

/**
 * The header of a match (date, opponent, venue...) must be well formed or the document is malformed. Its log is read
 * on its own: one match with a bad row must not hide the whole calendar from the families (FG-11).
 */
function toMatch(raw: unknown, index: number): FamilyMatchData {
  const row = record(raw);
  if (typeof row.is_home !== "boolean") throw new Error(MALFORMED);
  return {
    id: ordinal(index),
    date: text(row.match_date),
    kickoffAt: instantOrNull(row.kickoff_at),
    opponent: text(row.opponent),
    isHome: row.is_home,
    round: roundOrNull(row.round),
    competition: textOrNull(row.competition),
    ...toLog(row),
  };
}

/**
 * Reads a family calendar through the single anon-callable RPC `family_calendar` (FC-2). The RPC answers null for
 * any hash that is malformed, unknown, rotated or deleted. A failing call throws a generic error: an outage must
 * never look like a revoked link, and nothing from the backend is echoed.
 */
export function createFamilyCalendarSource(client: AnonClient): FamilyCalendarSource {
  return {
    async read(tokenHash) {
      const { data, error } = await client.rpc("family_calendar", { p_token_hash: tokenHash });
      if (error) throw new Error("Could not load the family calendar");
      if (data === null || data === undefined) return null;
      const document = record(data);
      const calendar: FamilyCalendarData = {
        teamName: text(document.team_name),
        matches: list(document.matches).map(toMatch),
        players: list(document.players).map(toMember),
        archivedScorers: list(document.archived_scorers).map(toMember),
      };
      return calendar;
    },
  };
}
