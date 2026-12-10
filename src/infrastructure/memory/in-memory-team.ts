import type { SquadStore, TeamDeps, TeamDetails, TeamStore } from "@/application/team/ports";
import type { Player, Position } from "@/domain/player";
import { err, ok } from "@/domain/shared/result";
import { FORMAT_PRESETS, type Kit, type MatchFormat } from "@/domain/team";

export interface InMemoryTeamOptions {
  /** Teams the simulated viewer can see (what RLS would allow); `undefined` means all of them. */
  readonly visibleTeams?: readonly string[];
  /** Makes every port call throw this error, to prove failures never reach the caller's result. */
  readonly failWith?: Error;
}

interface KitRow {
  teamId: string;
  name: string;
  archived: boolean;
}

interface PlayerRow {
  teamId: string;
  name: string;
  position?: Position;
  sortOrder: number;
  archived: boolean;
}

const nameKey = (name: string): string => name.trim().toLowerCase();

/**
 * In-memory team and squad adapters for tests and development. They mimic what the Supabase adapters and the
 * RPCs guarantee: archived rows stay resolvable, numbers of archived kits are kept but hidden, duplicate
 * active kit names are refused. `calls()` counts every port invocation.
 */
export function createInMemoryTeam(options: InMemoryTeamOptions = {}) {
  const teams = new Map<string, { name: string; format: MatchFormat }>();
  const kits = new Map<string, KitRow>();
  const players = new Map<string, PlayerRow>();
  const numbers = new Map<string, number>();
  let calls = 0;
  let nextId = 1;

  const touch = () => {
    calls += 1;
    if (options.failWith) throw options.failWith;
  };
  const generatedId = () => `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;
  const numberKey = (playerId: string, kitId: string) => `${playerId}|${kitId}`;
  const visible = (teamId: string) => options.visibleTeams === undefined || options.visibleTeams.includes(teamId);

  const kitsOf = (teamId: string, archived: boolean): Kit[] =>
    [...kits.entries()]
      .filter(([, row]) => row.teamId === teamId && row.archived === archived)
      .map(([kitId, row]) => ({ id: kitId, name: row.name }));

  const nameTaken = (teamId: string, name: string, exceptKitId?: string): boolean =>
    [...kits.entries()].some(
      ([kitId, row]) =>
        row.teamId === teamId && !row.archived && kitId !== exceptKitId && nameKey(row.name) === nameKey(name),
    );

  const toPlayer = (playerId: string, row: PlayerRow): Player => {
    const shirtNumbers: Record<string, number> = {};
    for (const [kitId, kit] of kits) {
      const value = numbers.get(numberKey(playerId, kitId));
      if (kit.teamId === row.teamId && !kit.archived && value !== undefined) shirtNumbers[kitId] = value;
    }
    return {
      id: playerId,
      teamId: row.teamId,
      name: row.name,
      shirtNumbers,
      ...(row.position !== undefined && { position: row.position }),
    };
  };

  const playerOf = (teamId: string, playerId: string): PlayerRow | undefined => {
    const row = players.get(playerId);
    return row?.teamId === teamId ? row : undefined;
  };

  const team: TeamStore = {
    async load(teamId) {
      touch();
      const row = teams.get(teamId);
      if (!row || !visible(teamId)) return null;
      const details: TeamDetails = {
        id: teamId,
        name: row.name,
        format: structuredClone(row.format),
        kits: kitsOf(teamId, false),
        archivedKits: kitsOf(teamId, true),
      };
      return details;
    },
    async updateSettings(teamId, settings) {
      touch();
      const row = teams.get(teamId);
      if (row) teams.set(teamId, { name: settings.name, format: structuredClone(settings.format) });
    },
  };

  const squad: SquadStore = {
    async addKit(teamId, kit) {
      touch();
      if (nameTaken(teamId, kit.name)) return err("duplicate");
      kits.set(kit.id, { teamId, name: kit.name.trim(), archived: false });
      return ok(undefined);
    },
    async renameKit(teamId, kitId, name) {
      touch();
      const row = kits.get(kitId);
      if (row?.teamId !== teamId) return ok(undefined);
      if (nameTaken(teamId, name, kitId)) return err("duplicate");
      row.name = name.trim();
      return ok(undefined);
    },
    async archiveKit(teamId, kitId) {
      touch();
      const row = kits.get(kitId);
      if (row?.teamId !== teamId) throw new Error("not-found");
      if (kitsOf(teamId, false).every((kit) => kit.id === kitId)) throw new Error("last-active-kit");
      row.archived = true;
    },
    async restoreKit(teamId, kitId) {
      touch();
      const row = kits.get(kitId);
      if (row?.teamId !== teamId) throw new Error("not-found");
      if (nameTaken(teamId, row.name, kitId)) return err("duplicate");
      row.archived = false;
      return ok(undefined);
    },
    async listPlayers(teamId, { archived }) {
      touch();
      return [...players.entries()]
        .filter(([, row]) => row.teamId === teamId && row.archived === archived)
        .sort(([, a], [, b]) => a.sortOrder - b.sortOrder)
        .map(([playerId, row]) => toPlayer(playerId, row));
    },
    async findPlayer(teamId, playerId) {
      touch();
      const row = playerOf(teamId, playerId);
      return row ? toPlayer(playerId, row) : null;
    },
    async savePlayer(teamId, player) {
      touch();
      const activeKits = new Set(kitsOf(teamId, false).map((kit) => kit.id));
      for (const kitId of Object.keys(player.shirtNumbers)) {
        if (!activeKits.has(kitId)) throw new Error("unknown-kit");
      }
      const existing = playerOf(teamId, player.id);
      const sortOrder =
        existing?.sortOrder ??
        Math.max(-1, ...[...players.values()].filter((row) => row.teamId === teamId).map((row) => row.sortOrder)) + 1;
      players.set(player.id, {
        teamId,
        name: player.name,
        sortOrder,
        archived: existing?.archived ?? false,
        ...(player.position !== undefined && { position: player.position }),
      });
      for (const kitId of activeKits) {
        const value = player.shirtNumbers[kitId];
        if (value === undefined) numbers.delete(numberKey(player.id, kitId));
        else numbers.set(numberKey(player.id, kitId), value);
      }
    },
    async archivePlayer(teamId, playerId) {
      touch();
      const row = playerOf(teamId, playerId);
      if (row) row.archived = true;
    },
    async restorePlayer(teamId, playerId) {
      touch();
      const row = playerOf(teamId, playerId);
      if (row) row.archived = false;
    },
    async reorder(teamId, playerIds) {
      touch();
      if (playerIds.some((playerId) => !playerOf(teamId, playerId))) throw new Error("not-found");
      playerIds.forEach((playerId, index) => {
        (playerOf(teamId, playerId) as PlayerRow).sortOrder = index;
      });
    },
  };

  /** Fixture helper: a team with its first active kit (default "Home"; `kitId` is unused when `kitName` is null). */
  async function seedTeam(name: string, seed: { kitName?: string | null; format?: MatchFormat } = {}) {
    const teamId = generatedId();
    const kitId = generatedId();
    teams.set(teamId, { name, format: structuredClone(seed.format ?? FORMAT_PRESETS.F7) });
    // `kitName: null` seeds a legacy team without kits (TSP-9).
    if (seed.kitName !== null) kits.set(kitId, { teamId, name: seed.kitName ?? "Home", archived: false });
    return { teamId, kitId };
  }

  const deps: TeamDeps = { team, squad, newId: generatedId };
  return { team, squad, deps, seedTeam, calls: () => calls };
}
