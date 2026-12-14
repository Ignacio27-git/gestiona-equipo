import { projectMatch, type LocalDate, type PlayerMinutes, type RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import { isMatchOver, type LiveRosterEntry } from "./live-view";
import { utcToMadrid } from "./madrid-time";

/** Name shown for an id in the log that the roster cannot resolve (same word the console uses). */
const UNKNOWN_PLAYER_NAME = "Jugador";
const NO_NUMBER = "—";
const TITLE = "Informe de minutos";
const LEGEND = "POR = portero · INV = invitado";

/** What the report says about the match besides its event log. */
export interface MinutesReportMeta {
  readonly ownName: string;
  readonly rivalName: string;
  /** Madrid-local match day; the kickoff instant, when known, decides the printed date. */
  readonly date: LocalDate;
  readonly kickoffAt: number | null;
  readonly competition: string | null;
  readonly round: number | null;
}

/** A display-ready minutes report: every string is final, so a renderer only lays it out. No goals (user decision). */
export interface MinutesReport {
  /** `<team>-vs-<rival>-YYYY-MM-DD.pdf`, lowercase ascii. */
  readonly fileName: string;
  readonly title: string;
  /** `<own> a – b <rival>`: the final score only. */
  readonly scoreLine: string;
  /** Madrid date and kickoff time, then competition and round when present. */
  readonly details: readonly string[];
  /** Dorsal, Jugador, one per period, Total. */
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
  readonly legend: string;
}

/** `ready` once the last period of the format has ended; otherwise (or for a broken log) there is no report. */
export type MinutesReportResult =
  | { readonly kind: "ready"; readonly report: MinutesReport }
  | { readonly kind: "not-ended" };

/** Whole seconds as `mm:ss`; minutes are not capped at 59. */
export function formatMinSec(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function slug(text: string, fallback: string): string {
  const clean = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean === "" ? fallback : clean;
}

/** `<team>-vs-<rival>-<YYYY-MM-DD>.pdf`: accents stripped, separators collapsed to single hyphens. */
export function slugFileName(teamName: string, rivalName: string, date: LocalDate): string {
  return `${slug(teamName, "equipo")}-vs-${slug(rivalName, "rival")}-${date}.pdf`;
}

const dayFormatter = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** `domingo, 13 de diciembre de 2026` from a `YYYY-MM-DD` day. */
function longDate(date: LocalDate): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return dayFormatter.format(Date.UTC(year, month - 1, day));
}

function playerRow(entry: PlayerMinutes, byId: ReadonlyMap<string, LiveRosterEntry>, periods: number): string[] {
  const known = byId.get(entry.playerId);
  const marks = `${known?.goalkeeper === true ? " (POR)" : ""}${known?.guest === true ? " (INV)" : ""}`;
  const perPeriod = Array.from({ length: periods }, (_, index) => entry.periodSeconds[index] ?? 0);
  const total = perPeriod.reduce((sum, seconds) => sum + seconds, 0);
  return [
    known?.number == null ? NO_NUMBER : String(known.number),
    `${known?.name ?? UNKNOWN_PLAYER_NAME}${marks}`,
    ...perPeriod.map(formatMinSec),
    formatMinSec(total),
  ];
}

function ordinal(period: number): string {
  return `${period}ª P`;
}

/**
 * The minutes report of a finished match (pure, client safe). It never reads a clock: once the match is over
 * the projection does not depend on `now`, so the latest event instant stands in for it.
 */
export function buildMinutesReport(input: {
  readonly log: readonly RecordedEvent[];
  readonly format: MatchFormat;
  readonly roster: readonly LiveRosterEntry[];
  readonly meta: MinutesReportMeta;
}): MinutesReportResult {
  const { log, format, roster, meta } = input;
  const now = log.reduce((latest, event) => Math.max(latest, event.at), 0);
  const projected = projectMatch(log, format, now);
  if (!projected.ok) return { kind: "not-ended" };
  const projection = projected.value;
  if (!isMatchOver(projection.clock.state, projection.clock.period, format)) return { kind: "not-ended" };

  const periods = Math.max(format.periods, projection.clock.period);
  const byId = new Map(roster.map((entry) => [entry.id, entry]));
  const kickoff = meta.kickoffAt === null ? null : utcToMadrid(meta.kickoffAt);
  const date = kickoff?.date ?? meta.date;
  const when = kickoff === null ? longDate(date) : `${longDate(date)} · ${kickoff.time}`;
  const competition = [meta.competition, meta.round === null ? null : `Jornada ${meta.round}`].filter(
    (part): part is string => part !== null,
  );

  return {
    kind: "ready",
    report: {
      fileName: slugFileName(meta.ownName, meta.rivalName, date),
      title: TITLE,
      scoreLine: `${meta.ownName} ${projection.score.own} – ${projection.score.opponent} ${meta.rivalName}`,
      details: [when, ...(competition.length > 0 ? [competition.join(" · ")] : [])],
      columns: ["Dorsal", "Jugador", ...Array.from({ length: periods }, (_, index) => ordinal(index + 1)), "Total"],
      rows: projection.players.map((entry) => playerRow(entry, byId, periods)),
      legend: LEGEND,
    },
  };
}
