import type { MatchStore } from "@/application/match/ports";
import type { Match } from "@/domain/match";

interface Row {
  teamId: string;
  match: Match;
  archived: boolean;
}

/**
 * In-memory `MatchStore` for tests and development. It follows the port contract: rows are scoped by team,
 * archived rows stay resolvable, archive/restore are idempotent and values are copied in both directions so
 * callers can never mutate stored data. There is no delete.
 */
export function createInMemoryMatches(): MatchStore {
  const rows = new Map<string, Row>();

  const rowOf = (teamId: string, matchId: string): Row | undefined => {
    const row = rows.get(matchId);
    return row?.teamId === teamId ? row : undefined;
  };
  const existing = (teamId: string, matchId: string): Row => {
    const row = rowOf(teamId, matchId);
    if (row === undefined) throw new Error("not-found");
    return row;
  };

  return {
    async list(teamId, { archived }) {
      return [...rows.values()]
        .filter((row) => row.teamId === teamId && row.archived === archived)
        .map((row) => structuredClone(row.match));
    },
    async find(teamId, matchId) {
      const row = rowOf(teamId, matchId);
      return row ? { match: structuredClone(row.match), archived: row.archived } : null;
    },
    async create(teamId, match) {
      if (rows.has(match.id)) throw new Error("duplicate");
      rows.set(match.id, { teamId, match: structuredClone(match), archived: false });
    },
    async update(teamId, match) {
      existing(teamId, match.id).match = structuredClone(match);
    },
    async archive(teamId, matchId) {
      existing(teamId, matchId).archived = true;
    },
    async restore(teamId, matchId) {
      existing(teamId, matchId).archived = false;
    },
  };
}
