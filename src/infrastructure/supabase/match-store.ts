import "server-only";

import type { MatchStore, StoredMatch } from "@/application/match/ports";
import { createMatch, type Match } from "@/domain/match";

import { rowsOf, type QueryClient } from "./query-types";

const COLUMNS = "id,team_id,opponent,is_home,kit_id,match_date,kickoff_at,round,competition,format,archived_at";

function toStored(row: Record<string, unknown>): StoredMatch {
  const kickoffAt = row.kickoff_at === null || row.kickoff_at === undefined ? null : Date.parse(String(row.kickoff_at));
  if (kickoffAt !== null && Number.isNaN(kickoffAt)) throw new Error("Malformed match row");
  // Rebuilding through the domain constructor re-validates the row and returns the frozen value.
  const built = createMatch({
    id: row.id as string,
    teamId: row.team_id as string,
    opponent: row.opponent as string,
    isHome: row.is_home as boolean,
    kitId: (row.kit_id as string | null | undefined) ?? null,
    date: row.match_date as string,
    kickoffAt,
    round: (row.round as number | null | undefined) ?? null,
    competition: (row.competition as string | null | undefined) ?? null,
    format: row.format as Match["format"],
  });
  if (!built.ok) throw new Error("Malformed match row");
  return { match: built.value, archived: row.archived_at !== null && row.archived_at !== undefined };
}

/** Editable columns only: team and id are never rewritten, and the archive state has its own operations. */
function editableColumns(match: Match) {
  return {
    opponent: match.opponent,
    is_home: match.isHome,
    kit_id: match.kitId,
    match_date: match.date,
    kickoff_at: match.kickoffAt === null ? null : new Date(match.kickoffAt).toISOString(),
    round: match.round,
    competition: match.competition,
    format: match.format,
  };
}

/** Matches of one team under the caller's session: RLS decides what is visible. There is no delete (D-36 pattern). */
export function createMatchStore(client: QueryClient): MatchStore {
  async function find(teamId: string, matchId: string): Promise<StoredMatch | null> {
    const { data, error } = await client
      .from("matches")
      .select(COLUMNS)
      .eq("id", matchId)
      .eq("team_id", teamId)
      .maybeSingle();
    if (error) throw new Error("Could not load the match");
    if (data === null || data === undefined) return null;
    return toStored(data as Record<string, unknown>);
  }

  return {
    async list(teamId, { archived }) {
      const base = client.from("matches").select(COLUMNS).eq("team_id", teamId);
      const { data, error } = await (archived ? base.not("archived_at", "is", null) : base.is("archived_at", null));
      if (error) throw new Error("Could not load the matches");
      return rowsOf(data).map((row) => toStored(row).match);
    },

    find,

    async create(teamId, match) {
      const { error } = await client
        .from("matches")
        .insert({ id: match.id, team_id: teamId, ...editableColumns(match) });
      if (error) throw new Error("Could not save the match");
    },

    async update(teamId, match) {
      const { data, error } = await client
        .from("matches")
        .update(editableColumns(match))
        .eq("id", match.id)
        .eq("team_id", teamId)
        .select("id");
      // RLS turns a refused update into zero rows, not an error: never report that as saved.
      if (error || rowsOf(data).length === 0) throw new Error("Could not save the match");
    },

    async archive(teamId, matchId) {
      const { data, error } = await client
        .from("matches")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", matchId)
        .eq("team_id", teamId)
        .is("archived_at", null)
        .select("id");
      if (error) throw new Error("Could not archive the match");
      if (rowsOf(data).length > 0) return;
      // Nothing changed: an already archived match keeps its archive time (idempotent); anything else is unknown.
      if ((await find(teamId, matchId)) === null) throw new Error("Could not archive the match");
    },

    async restore(teamId, matchId) {
      const { data, error } = await client
        .from("matches")
        .update({ archived_at: null })
        .eq("id", matchId)
        .eq("team_id", teamId)
        .select("id");
      if (error || rowsOf(data).length === 0) throw new Error("Could not restore the match");
    },
  };
}
