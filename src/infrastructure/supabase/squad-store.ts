import "server-only";

import type { KitWriteResult, SquadStore } from "@/application/team/ports";
import type { Player } from "@/domain/player";
import { validatePosition } from "@/domain/player";
import { err, ok } from "@/domain/shared/result";

import { rowsOf, UNIQUE_VIOLATION, type QueryClient } from "./query-types";

const PLAYER_COLUMNS = "id,name,position,archived_at,player_kit_numbers(kit_id,number)";

function toPlayer(teamId: string, row: Record<string, unknown>, activeKits: ReadonlySet<string>): Player {
  if (typeof row.id !== "string" || typeof row.name !== "string") throw new Error("Malformed player row");
  const shirtNumbers: Record<string, number> = {};
  for (const entry of rowsOf(row.player_kit_numbers)) {
    if (typeof entry.kit_id !== "string" || !Number.isInteger(entry.number)) throw new Error("Malformed player row");
    // Numbers of archived kits stay stored but out of the active view.
    if (activeKits.has(entry.kit_id)) shirtNumbers[entry.kit_id] = entry.number as number;
  }
  const player = { id: row.id, teamId, name: row.name, shirtNumbers };
  if (row.position === null || row.position === undefined) return player;
  const position = validatePosition(row.position);
  if (!position.ok) throw new Error("Malformed player row");
  return { ...player, position: position.value };
}

/** Kits and players of one team under the caller's session. Writes that must be atomic go through RPCs. */
export function createSquadStore(client: QueryClient): SquadStore {
  async function activeKitIds(teamId: string): Promise<Set<string>> {
    const { data, error } = await client.from("kits").select("id").eq("team_id", teamId).is("archived_at", null);
    if (error) throw new Error("Could not load the squad");
    return new Set(rowsOf(data).flatMap((row) => (typeof row.id === "string" ? [row.id] : [])));
  }

  /** A duplicate active name is the one expected failure; anything else is unavailable. */
  function kitWritten(error: { code?: string } | null): KitWriteResult {
    if (error?.code === UNIQUE_VIOLATION) return err("duplicate");
    if (error) throw new Error("Could not save the kit");
    return ok(undefined);
  }

  async function updateKit(teamId: string, kitId: string, values: Record<string, unknown>): Promise<KitWriteResult> {
    const { error } = await client.from("kits").update(values).eq("id", kitId).eq("team_id", teamId);
    return kitWritten(error);
  }

  async function updatePlayer(teamId: string, playerId: string, archivedAt: string | null): Promise<void> {
    const { error } = await client
      .from("players")
      .update({ archived_at: archivedAt })
      .eq("id", playerId)
      .eq("team_id", teamId);
    if (error) throw new Error("Could not update the player");
  }

  return {
    async addKit(teamId, kit) {
      const { error } = await client.from("kits").insert({ id: kit.id, team_id: teamId, name: kit.name });
      return kitWritten(error);
    },

    renameKit: (teamId, kitId, name) => updateKit(teamId, kitId, { name }),

    async archiveKit(teamId, kitId) {
      const { error } = await client.rpc("archive_kit", { p_team_id: teamId, p_kit_id: kitId });
      if (error) throw new Error("Could not archive the kit");
    },

    restoreKit: (teamId, kitId) => updateKit(teamId, kitId, { archived_at: null }),

    async listPlayers(teamId, { archived }) {
      const base = client.from("players").select(PLAYER_COLUMNS).eq("team_id", teamId);
      const filtered = archived ? base.not("archived_at", "is", null) : base.is("archived_at", null);
      const [players, kits] = await Promise.all([filtered.order("sort_order", { ascending: true }), activeKitIds(teamId)]);
      if (players.error) throw new Error("Could not load the squad");
      return rowsOf(players.data).map((row) => toPlayer(teamId, row, kits));
    },

    async findPlayer(teamId, playerId) {
      const query = client.from("players").select(PLAYER_COLUMNS).eq("id", playerId).eq("team_id", teamId).maybeSingle();
      const [player, kits] = await Promise.all([query, activeKitIds(teamId)]);
      if (player.error) throw new Error("Could not load the squad");
      if (typeof player.data !== "object" || player.data === null) return null;
      return toPlayer(teamId, player.data as Record<string, unknown>, kits);
    },

    async savePlayer(teamId, player) {
      const { error } = await client.rpc("save_player", {
        p_team_id: teamId,
        p_id: player.id,
        p_name: player.name,
        p_position: player.position ?? null,
        p_numbers: player.shirtNumbers,
      });
      if (error) throw new Error("Could not save the player");
    },

    // "now" is evaluated by the database, so the application never reads a clock (D-04, D-11).
    archivePlayer: (teamId, playerId) => updatePlayer(teamId, playerId, "now"),

    restorePlayer: (teamId, playerId) => updatePlayer(teamId, playerId, null),

    async reorder(teamId, playerIds) {
      const { error } = await client.rpc("reorder_players", { p_team_id: teamId, p_ids: [...playerIds] });
      if (error) throw new Error("Could not reorder the squad");
    },
  };
}
