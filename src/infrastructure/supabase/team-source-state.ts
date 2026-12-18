import "server-only";

import { SourceStateDenied, SourceStateNotFound } from "@/application/importer/source-state-errors";
import type { SourceMatchRow, SourcePlayerRow, SourceState, TeamSourceState } from "@/application/importer/team-importer";

import type { QueryClient } from "./query-types";

const malformed = (): never => {
  throw new Error("Malformed team state");
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : malformed());
const flag = (value: unknown): boolean => (typeof value === "boolean" ? value : malformed());
const nullableText = (value: unknown): string | null => (value === null ? null : text(value));
const nullableRound = (value: unknown): number | null => (value === null ? null : typeof value === "number" && Number.isInteger(value) ? value : malformed());

function rows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return malformed();
  return value.map((row) => (isRecord(row) ? row : malformed()));
}

function player(row: Record<string, unknown>): SourcePlayerRow {
  return { id: text(row.id), name: text(row.name), sourceRef: nullableText(row.source_ref), archived: flag(row.archived) };
}

function match(row: Record<string, unknown>): SourceMatchRow {
  return {
    id: text(row.id),
    opponent: text(row.opponent),
    date: text(row.match_date),
    isHome: flag(row.is_home),
    round: nullableRound(row.round),
    sourceRef: nullableText(row.source_ref),
    archived: flag(row.archived),
    hasEvents: flag(row.has_events),
  };
}

/**
 * Reads the stored rows of a team through the read-only `team_source_state` RPC under the admin's own session
 * (RR-2). Errors are typed and never carry database text or names (RR-3).
 */
export function createTeamSourceState(client: QueryClient): TeamSourceState {
  return {
    async read(teamId): Promise<SourceState> {
      const { data, error } = await client.rpc("team_source_state", { p_team_id: teamId });
      if (error) {
        if (error.code === "42501") throw new SourceStateDenied();
        if (error.code === "P0002") throw new SourceStateNotFound();
        throw new Error("Could not read the team state");
      }
      if (!isRecord(data)) return malformed();
      return { players: rows(data.players).map(player), matches: rows(data.matches).map(match) };
    },
  };
}
