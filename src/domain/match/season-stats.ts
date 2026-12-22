import type { PlayerMinutes } from "@/domain/match/fold";
import type { GoalEntry } from "@/domain/match/goals";
import type { PlayerId } from "@/domain/player";

/** What the season needs from one finished, projected match: minutes, counted goals and the registered guests. */
export interface CountedMatch {
  readonly players: readonly PlayerMinutes[];
  /** Counted goals only (voided goals are already gone from a projection). */
  readonly goals: readonly GoalEntry[];
  readonly guests: readonly { readonly id: PlayerId; readonly name: string }[];
}

export interface SeasonTally {
  /** Matches where the player had minutes above zero or at least one counted goal. */
  readonly matchesPlayed: number;
  readonly seconds: number;
  readonly goals: number;
}

export interface SeasonTotals {
  /**
   * Keyed by player id: squad and archived players, and any scorer id that appears in a match (the caller keeps
   * only the ids it knows, so an unknown scorer never reaches a row).
   */
  readonly byPlayer: ReadonlyMap<PlayerId, SeasonTally>;
  /** Guests grouped across matches by their exact name; every registered guest has an entry. */
  readonly byGuestName: ReadonlyMap<string, SeasonTally>;
}

interface MutableTally {
  matchesPlayed: number;
  seconds: number;
  goals: number;
}

function tallyOf<K>(map: Map<K, MutableTally>, key: K): MutableTally {
  const existing = map.get(key);
  if (existing !== undefined) return existing;
  const created: MutableTally = { matchesPlayed: 0, seconds: 0, goals: 0 };
  map.set(key, created);
  return created;
}

/**
 * Pure sum of the per-match projections of the finished matches (D-11: nothing is stored). A guest belongs to the
 * match that registered it, so guests are grouped by name only among guests, never with a squad player.
 */
export function aggregateSeason(matches: readonly CountedMatch[]): SeasonTotals {
  const byPlayer = new Map<PlayerId, MutableTally>();
  const byGuestName = new Map<string, MutableTally>();

  for (const match of matches) {
    const guestName = new Map(match.guests.map((guest) => [guest.id, guest.name]));
    const secondsOf = new Map<PlayerId, number>();
    for (const entry of match.players) secondsOf.set(entry.playerId, (secondsOf.get(entry.playerId) ?? 0) + entry.seconds);
    const goalsOf = new Map<PlayerId, number>();
    for (const goal of match.goals) {
      if (goal.side !== "own" || goal.scorer === null) continue;
      goalsOf.set(goal.scorer, (goalsOf.get(goal.scorer) ?? 0) + 1);
    }

    for (const name of guestName.values()) tallyOf(byGuestName, name);

    // Per guest name, the match counts once however many guests share the name in it.
    const guestNamesThatPlayed = new Set<string>();
    for (const id of new Set([...secondsOf.keys(), ...goalsOf.keys()])) {
      const seconds = secondsOf.get(id) ?? 0;
      const goals = goalsOf.get(id) ?? 0;
      const name = guestName.get(id);
      const tally = name === undefined ? tallyOf(byPlayer, id) : tallyOf(byGuestName, name);
      tally.seconds += seconds;
      tally.goals += goals;
      if (seconds > 0 || goals > 0) {
        if (name === undefined) tally.matchesPlayed += 1;
        else guestNamesThatPlayed.add(name);
      }
    }
    for (const name of guestNamesThatPlayed) tallyOf(byGuestName, name).matchesPlayed += 1;
  }

  return { byPlayer, byGuestName };
}
