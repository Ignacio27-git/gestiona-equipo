import type { TeamFailure, SquadStore } from "@/application/team/ports";
import type { GuestPlayer } from "@/domain/player";
import type { MatchId } from "@/domain/match";
import type { Result } from "@/domain/shared/result";

import type { MatchEventStore } from "./event-store";
import type { MatchDeps } from "./ports";

/**
 * The guests of one match, fixed at the lineup (state decision 9): there is deliberately no edit or remove. The
 * adapter runs under the caller's session, so RLS decides what is visible; a match of another team lists nothing.
 */
export interface MatchGuestStore {
  /** In the order they were added. */
  list(teamId: string, matchId: MatchId): Promise<GuestPlayer[]>;
  /** Stores a new guest of the match; an id that already exists throws. */
  add(teamId: string, guest: GuestPlayer): Promise<void>;
}

/** What the live match needs on top of the calendar dependencies. */
export type LiveMatchDeps = MatchDeps & {
  readonly events: MatchEventStore;
  readonly guests: MatchGuestStore;
  readonly squad: SquadStore;
};

/** Every way a live-match action can fail; later kinds (event not allowed, undo not allowed) extend it. */
export type LiveFailure = TeamFailure | { readonly kind: "match-started" };

export type LiveResult<T> = Result<T, LiveFailure>;
