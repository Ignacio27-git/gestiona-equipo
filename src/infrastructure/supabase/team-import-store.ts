import "server-only";

import type { ImportCounts, TeamImportStore } from "@/application/importer/team-importer";

import type { QueryClient } from "./query-types";

const count = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new Error("Malformed import reply");
  return value;
};

/**
 * Writes an import through the `import_team_from_source` RPC under the admin's own session: one security
 * invoker transaction that locks the team, deduplicates, links and inserts (RI-3, RI-5, RI-6). Errors never carry
 * database text or names (RI-10).
 */
export function createTeamImportStore(client: QueryClient): TeamImportStore {
  return {
    async importTeam(teamId, rows) {
      const { data, error } = await client.rpc("import_team_from_source", {
        p_team_id: teamId,
        p_players: rows.players.map((player) => ({ name: player.name, source_ref: player.sourceRef })),
        p_matches: rows.matches.map((match) => ({
          opponent: match.opponent,
          is_home: match.isHome,
          match_date: match.date,
          round: match.round,
          source_ref: match.sourceRef,
        })),
      });
      if (error) throw new Error("Could not import the team");
      const reply = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
      const counts: ImportCounts = {
        playersAdded: count(reply.players_added),
        playersLinked: count(reply.players_linked),
        playersSkipped: count(reply.players_skipped),
        matchesAdded: count(reply.matches_added),
        matchesLinked: count(reply.matches_linked),
        matchesSkipped: count(reply.matches_skipped),
      };
      return counts;
    },
  };
}
