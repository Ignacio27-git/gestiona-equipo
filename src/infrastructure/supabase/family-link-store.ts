import "server-only";

import type { FamilyLinkStore } from "@/application/family/ports";

import { rowsOf, UNIQUE_VIOLATION, type QueryClient } from "./query-types";

const TABLE = "team_family_links";

function instantOf(value: unknown): number {
  const instant = typeof value === "string" ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(instant)) throw new Error("Malformed family link row");
  return instant;
}

/**
 * The family link of a team under the caller's own session (RLS: members of the team and the club admin). The hash
 * is the bearer key of the public calendar, so this adapter never reads it back: no query selects `token_hash`,
 * `create` asks for no row, and `rotate` asks for the team id only. A refusal by RLS (42501) is an error, never
 * "exists" or "missing", and no message from the backend is passed on.
 */
export function createFamilyLinkStore(client: QueryClient, now: () => number = Date.now): FamilyLinkStore {
  return {
    async status(teamId) {
      const { data, error } = await client.from(TABLE).select("created_at,rotated_at").eq("team_id", teamId).maybeSingle();
      if (error) throw new Error("Could not load the family link");
      if (data === null || data === undefined) return null;
      const row = data as Record<string, unknown>;
      return { createdAt: instantOf(row.created_at), rotatedAt: row.rotated_at === null ? null : instantOf(row.rotated_at) };
    },

    async create(teamId, tokenHash) {
      const { error } = await client.from(TABLE).insert({ team_id: teamId, token_hash: tokenHash });
      if (error?.code === UNIQUE_VIOLATION) return "exists";
      if (error) throw new Error("Could not create the family link");
      return "created";
    },

    async rotate(teamId, tokenHash) {
      const { data, error } = await client
        .from(TABLE)
        .update({ token_hash: tokenHash, rotated_at: new Date(now()).toISOString() })
        .eq("team_id", teamId)
        .select("team_id");
      if (error) throw new Error("Could not replace the family link");
      return rowsOf(data).length === 0 ? "missing" : "rotated";
    },

    async remove(teamId) {
      const { error } = await client.from(TABLE).delete().eq("team_id", teamId);
      if (error) throw new Error("Could not remove the family link");
    },
  };
}
