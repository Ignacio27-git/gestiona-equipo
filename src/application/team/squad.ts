import type { Viewer } from "@/application/access/viewer";
import {
  createPlayer,
  moveInOrder,
  numberClashes,
  SORT_MODES,
  sortSquad,
  type Player,
  type PlayerId,
  type Position,
  type ShirtNumbers,
  type SortMode,
} from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok } from "@/domain/shared/result";

import { asTeamMember, invalidFields } from "./guard";
import type { TeamDeps, TeamDetails, TeamResult } from "./ports";
import { toDomainTeam } from "./team-settings";

function isSortMode(value: unknown): value is SortMode {
  return typeof value === "string" && (SORT_MODES as readonly string[]).includes(value);
}

export interface Squad {
  readonly team: TeamDetails;
  readonly players: readonly Player[];
  readonly sort: SortMode;
  /** The kit whose numbers sort and display; the first active kit unless one was asked for. */
  readonly kitId: string | undefined;
}

/** Active players sorted for display. Unknown sort values fall back to the manual order (SMU-2). */
export function listSquad(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; sort?: unknown; kitId?: unknown },
): Promise<TeamResult<Squad>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const sort = isSortMode(input.sort) ? input.sort : "manual";
    const kitId = team.kits.find((kit) => kit.id === input.kitId)?.id ?? team.kits[0]?.id;
    const players = await deps.squad.listPlayers(team.id, { archived: false });
    return ok({ team, players: sortSquad(players, sort, kitId), sort, kitId });
  });
}

export function listArchivedPlayers(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown },
): Promise<TeamResult<Player[]>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) =>
    ok(await deps.squad.listPlayers(team.id, { archived: true })),
  );
}

/** Resolves a player by id, archived ones included (their names must keep resolving). */
export function getSquadPlayer(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; playerId: unknown },
): Promise<TeamResult<Player>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const player = await deps.squad.findPlayer(team.id, input.playerId as PlayerId);
    return player === null ? err({ kind: "not-found" }) : ok(player);
  });
}

/** Another player wears the same number in the same kit: shown as a warning, never blocks the save (D-32). */
export interface NumberClash {
  readonly kitId: string;
  readonly number: number;
  readonly withPlayers: readonly string[];
}

export interface SavedPlayer {
  readonly player: Player;
  readonly clashes: readonly NumberClash[];
}

/** Form values: "" or null mean "not set"; numeric strings are parsed so the domain can judge them. */
function parseNumber(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : Number(trimmed);
  }
  return value as number;
}

function parseNumbers(input: unknown): Record<string, number> {
  if (typeof input !== "object" || input === null) return {};
  const entries: [string, number][] = [];
  for (const [kitId, raw] of Object.entries(input)) {
    const value = parseNumber(raw);
    if (value !== undefined) entries.push([kitId, value]);
  }
  return Object.fromEntries(entries);
}

function parsePosition(value: unknown): Position | undefined {
  return value === undefined || value === null || value === "" ? undefined : (value as Position);
}

/**
 * Creates (no `playerId`) or updates a player of the team. `numbers` is the complete set for the active kits:
 * a kit left out, or sent empty, ends up without a number.
 */
export function saveSquadPlayer(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; playerId?: unknown; name: unknown; position?: unknown; numbers?: unknown },
): Promise<TeamResult<SavedPlayer>> {
  return asTeamMember(deps, viewer, input.teamId, async (details) => {
    const editing = input.playerId !== undefined && input.playerId !== null && input.playerId !== "";
    if (editing && (await deps.squad.findPlayer(details.id, input.playerId as PlayerId)) === null) {
      return err({ kind: "not-found" });
    }

    const created = createPlayer(toDomainTeam(details), {
      id: editing ? (input.playerId as PlayerId) : deps.newId(),
      name: input.name as string,
      shirtNumbers: parseNumbers(input.numbers) as ShirtNumbers,
      position: parsePosition(input.position),
    });
    if (!created.ok) return invalidFields(...created.error);

    const others = await deps.squad.listPlayers(details.id, { archived: false });
    await deps.squad.savePlayer(details.id, created.value);
    return ok({ player: created.value, clashes: clashesOf(created.value, others) });
  });
}

function clashesOf(player: Player, others: readonly Player[]): NumberClash[] {
  return Object.entries(player.shirtNumbers).flatMap(([kitId, number]) => {
    const taken = numberClashes(others, kitId, number, player.id);
    return taken.length === 0 ? [] : [{ kitId, number, withPlayers: taken.map((other) => other.name) }];
  });
}

async function setArchived(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; playerId: unknown },
  archived: boolean,
): Promise<TeamResult<void>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const playerId = input.playerId as PlayerId;
    if ((await deps.squad.findPlayer(team.id, playerId)) === null) return err({ kind: "not-found" });
    if (archived) await deps.squad.archivePlayer(team.id, playerId);
    else await deps.squad.restorePlayer(team.id, playerId);
    return ok(undefined);
  });
}

/** Archive is reversible and keeps the player's id, name and numbers (SMU-4). */
export function archiveSquadPlayer(deps: TeamDeps, viewer: Viewer | null, input: { teamId: unknown; playerId: unknown }) {
  return setArchived(deps, viewer, input, true);
}

export function restoreSquadPlayer(deps: TeamDeps, viewer: Viewer | null, input: { teamId: unknown; playerId: unknown }) {
  return setArchived(deps, viewer, input, false);
}

/** Moves a player one place in the manual order and persists the whole new order (last write wins). */
export function movePlayer(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; playerId: unknown; direction: unknown },
): Promise<TeamResult<void>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    if (input.direction !== "up" && input.direction !== "down") {
      const issue: FieldError = { field: "playerId", code: "mismatch" };
      return invalidFields(issue);
    }
    const order = (await deps.squad.listPlayers(team.id, { archived: false })).map((player) => player.id);
    if (!order.includes(input.playerId as PlayerId)) return err({ kind: "not-found" });
    await deps.squad.reorder(team.id, moveInOrder(order, input.playerId as PlayerId, input.direction));
    return ok(undefined);
  });
}
