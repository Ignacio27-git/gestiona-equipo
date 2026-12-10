import type { Player, PlayerId } from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import type { Result } from "@/domain/shared/result";
import type { Kit, KitId, MatchFormat } from "@/domain/team";

/**
 * A team as the management screens see it. `kits` are the active kits (what the domain knows); a legacy
 * team may have none. Archived kits stay readable so their names resolve and they can be restored.
 */
export interface TeamDetails {
  readonly id: string;
  readonly name: string;
  readonly format: MatchFormat;
  readonly kits: readonly Kit[];
  readonly archivedKits: readonly Kit[];
}

/**
 * Reads and settings of one team. The adapter runs under the caller's session, so RLS decides what is
 * visible: `load` answers null for a team that does not exist or that the caller cannot see.
 */
export interface TeamStore {
  load(teamId: string): Promise<TeamDetails | null>;
  /** Admin only (RLS): name and format of the team. Existing matches are never rewritten. */
  updateSettings(teamId: string, settings: { name: string; format: MatchFormat }): Promise<void>;
}

/** `duplicate`: an active kit of the team already has that name (case-insensitive, trimmed). */
export type KitWriteResult = Result<void, "duplicate">;

/**
 * Kits and players of one team. Players come with the numbers of the team's ACTIVE kits only; archived
 * kits and players stay stored (and resolvable by id) but leave the active views.
 */
export interface SquadStore {
  addKit(teamId: string, kit: Kit): Promise<KitWriteResult>;
  renameKit(teamId: string, kitId: KitId, name: string): Promise<KitWriteResult>;
  archiveKit(teamId: string, kitId: KitId): Promise<void>;
  restoreKit(teamId: string, kitId: KitId): Promise<KitWriteResult>;
  /** In stored (manual) order. */
  listPlayers(teamId: string, options: { archived: boolean }): Promise<Player[]>;
  /** Resolves archived players too. */
  findPlayer(teamId: string, playerId: PlayerId): Promise<Player | null>;
  /** Insert or update; a new player goes to the end; numbers of active kits are replaced by the player's. */
  savePlayer(teamId: string, player: Player): Promise<void>;
  archivePlayer(teamId: string, playerId: PlayerId): Promise<void>;
  restorePlayer(teamId: string, playerId: PlayerId): Promise<void>;
  /** Rewrites the manual order of the given active players; last write wins. */
  reorder(teamId: string, playerIds: readonly PlayerId[]): Promise<void>;
}

export interface TeamDeps {
  readonly team: TeamStore;
  readonly squad: SquadStore;
  /** Fresh id for a new kit or player (composition injects `crypto.randomUUID`). */
  readonly newId: () => string;
}

/** Every way a team-management action can fail. None carries text from the backend. */
export type TeamFailure =
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "forbidden" }
  | { readonly kind: "not-found" }
  | { readonly kind: "invalid"; readonly issues: readonly FieldError[] }
  | { readonly kind: "unavailable" };

export type TeamResult<T> = Result<T, TeamFailure>;
