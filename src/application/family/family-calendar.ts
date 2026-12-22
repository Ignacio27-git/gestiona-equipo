import { isMatchOver } from "@/application/match/live-view";
import { madridDate } from "@/application/match/madrid-time";
import { isFamilyToken } from "@/domain/family";
import { aggregateSeason, projectMatch, scoreEvents, splitCalendar, type CountedMatch, type Score } from "@/domain/match";

import type { FamilyCalendarData, FamilyCalendarDeps, FamilyMatch, FamilyMatchData, FamilySquadMember } from "./ports";

/**
 * What a family sees of a match result: the final score with the home team first, "pending" for a match that is past
 * its day but not finished (or whose log cannot be read), and nothing for a match still to come.
 */
export type FamilyResult = { readonly kind: "score"; readonly home: number; readonly away: number } | { readonly kind: "pending" } | null;

export type FamilyCalendarMatch = FamilyMatch & { readonly result: FamilyResult };

/** One line of the season goals list: a squad player, an archived scorer or a guest (marked). */
export interface FamilyGoalRow {
  readonly name: string;
  /** Shirt numbers of the active kits; empty when none and for guests. */
  readonly numbers: readonly number[];
  readonly goals: number;
  readonly guest: boolean;
}

/**
 * What the public page renders: the team name, its matches around today (Madrid) with results, and the season goals.
 * Deliberately no minutes, matches played or lineup data (FG-10): the view is built from score events only.
 */
export interface FamilyCalendarView {
  readonly teamName: string;
  /** Soonest first; an unfinished match of today stays here until Madrid midnight. */
  readonly upcoming: readonly FamilyCalendarMatch[];
  /** Most recent first: every past match and every finished match, whatever its date. */
  readonly played: readonly FamilyCalendarMatch[];
  readonly goals: readonly FamilyGoalRow[];
}

interface Folded {
  readonly finished: boolean;
  readonly score: Score;
  readonly counted: CountedMatch;
}

/** Folds the score-only view of a log; null when the log cannot be projected (the match is then skipped). */
function fold(match: FamilyMatchData, now: number): Folded | null {
  if (match.format === null || match.events === null) return null;
  const projected = projectMatch(scoreEvents(match.events), match.format, now);
  if (!projected.ok) return null;
  const { clock, score, goals } = projected.value;
  return {
    finished: isMatchOver(clock.state, clock.period, match.format),
    score,
    counted: { players: [], goals, guests: match.guests.map((guest) => ({ id: guest.id, name: guest.name })) },
  };
}

function resultOf(match: FamilyMatchData, folded: Folded | null, upcoming: boolean): FamilyResult {
  if (folded?.finished === true) {
    const { own, opponent } = folded.score;
    return match.isHome ? { kind: "score", home: own, away: opponent } : { kind: "score", home: opponent, away: own };
  }
  return upcoming ? null : { kind: "pending" };
}

const byName = (a: FamilyGoalRow, b: FamilyGoalRow): number => a.name.localeCompare(b.name, "es");

function goalRows(data: FamilyCalendarData, counted: readonly CountedMatch[]): FamilyGoalRow[] {
  const totals = aggregateSeason(counted);
  const row = (member: FamilySquadMember): FamilyGoalRow => ({
    name: member.name,
    numbers: member.numbers,
    goals: totals.byPlayer.get(member.id)?.goals ?? 0,
    guest: false,
  });
  const archived = data.archivedScorers.map(row).filter((entry) => entry.goals > 0).sort(byName);
  const guests = [...totals.byGuestName.entries()]
    .map(([name, tally]): FamilyGoalRow => ({ name, numbers: [], goals: tally.goals, guest: true }))
    .sort(byName);
  return [...data.players.map(row), ...archived, ...guests];
}

/**
 * The calendar behind a family link, or null when there is none to show. A malformed token is rejected by shape
 * before any port call (FC-4); the source only ever sees the hash (FC-2). `now` is data (D-04). A source failure
 * propagates: an outage must not look like a revoked link. The sections follow the date, except that a finished match
 * moves to "Jugados" at once (decision 23); a match whose events cannot be folded is skipped (FG-11).
 */
export async function familyCalendar(
  deps: FamilyCalendarDeps,
  token: unknown,
  now: number,
): Promise<FamilyCalendarView | null> {
  if (!isFamilyToken(token)) return null;
  const data = await deps.source.read(deps.tokens.hash(token));
  if (data === null) return null;

  const folded = new Map<string, Folded | null>(data.matches.map((match) => [match.id, fold(match, now)]));
  const isFinished = (match: FamilyMatchData): boolean => folded.get(match.id)?.finished === true;
  const view = (upcoming: boolean) => (match: FamilyMatchData): FamilyCalendarMatch => ({
    id: match.id,
    date: match.date,
    kickoffAt: match.kickoffAt,
    opponent: match.opponent,
    isHome: match.isHome,
    round: match.round,
    competition: match.competition,
    result: resultOf(match, folded.get(match.id) ?? null, upcoming),
  });

  const split = splitCalendar(data.matches, madridDate(now));
  // Finished matches dated today or later are never newer than a played one's day, so moving them in reverse keeps
  // "most recent first".
  const moved = split.upcoming.filter(isFinished);
  const upcoming = split.upcoming.filter((match) => !isFinished(match));
  const played = [...moved.reverse(), ...split.played];

  const counted = data.matches.flatMap((match) => {
    const entry = folded.get(match.id);
    return entry?.finished === true ? [entry.counted] : [];
  });

  return {
    teamName: data.teamName,
    upcoming: upcoming.map(view(true)),
    played: played.map(view(false)),
    goals: goalRows(data, counted),
  };
}
