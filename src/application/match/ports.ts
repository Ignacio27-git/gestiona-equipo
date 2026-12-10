import type { Match, MatchId } from "@/domain/match";

import type { TeamGuardDeps } from "@/application/team/guard";

/** Source of the current instant (epoch ms). Composition injects the system clock; tests fix it (D-04). */
export interface Clock {
  now(): number;
}

/** A stored match together with its persistence lifecycle: archiving is not part of the domain model. */
export interface StoredMatch {
  readonly match: Match;
  readonly archived: boolean;
}

/**
 * Matches of one team. The adapter runs under the caller's session, so RLS decides what is visible: a match
 * of another team answers null (`find`) or an empty list. There is deliberately no delete: a match leaves
 * the calendar by being archived and can be restored (D-36 pattern).
 */
export interface MatchStore {
  /** Active (`archived: false`) or archived matches of the team, in no particular order. */
  list(teamId: string, options: { archived: boolean }): Promise<Match[]>;
  /** Resolves archived matches too; null when the match does not exist for that team. */
  find(teamId: string, matchId: MatchId): Promise<StoredMatch | null>;
  /** Inserts a new match; an existing id throws. */
  create(teamId: string, match: Match): Promise<void>;
  /** Replaces every editable field of an existing match; an unknown match for that team throws. */
  update(teamId: string, match: Match): Promise<void>;
  /** Idempotent: an already archived match keeps its original archive time. Unknown match throws. */
  archive(teamId: string, matchId: MatchId): Promise<void>;
  /** Idempotent. Unknown match throws. */
  restore(teamId: string, matchId: MatchId): Promise<void>;
}

export type MatchDeps = TeamGuardDeps & {
  readonly matches: MatchStore;
  /** Fresh uuid for a new match (composition injects `crypto.randomUUID`). */
  readonly newId: () => string;
  readonly clock: Clock;
};
