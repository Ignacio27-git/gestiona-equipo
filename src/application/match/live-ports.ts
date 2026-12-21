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

/**
 * Every way a live-match action can fail. `match-started`: the lineup or a guest after kickoff. `event-not-allowed`:
 * an event type the console never records (bench changes). `undo-not-allowed`: a void that is not the undo
 * of the last period end, a void of an effective goal or substitution, or the restore of one (AD9). These are typed refusals, never D-10 warnings.
 * `claim-lost`: the device no longer holds the match's recording claim (another device took over, or the match was
 * released). `match-not-over`: a release was asked for a match that has not ended (MRC-7).
 */
export type LiveFailure =
  | TeamFailure
  | { readonly kind: "match-started" }
  | { readonly kind: "event-not-allowed" }
  | { readonly kind: "undo-not-allowed" }
  | { readonly kind: "claim-lost" }
  | { readonly kind: "match-not-over" };

export type LiveResult<T> = Result<T, LiveFailure>;
