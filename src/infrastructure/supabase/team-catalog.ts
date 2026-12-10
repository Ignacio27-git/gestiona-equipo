import "server-only";

import type { TeamCatalog } from "@/application/access/admin-ports";
import { toTeamSummary, type TeamSummary } from "@/application/access/team-summary";
import type { MatchFormat } from "@/domain/team";

type Rows = PromiseLike<{ data: unknown; error: unknown }>;

/** The slice of the admin's own session client the catalog uses; RLS lets an admin read and create every team. */
export interface TeamCatalogClient {
  from(table: "teams"): {
    select(columns: "id,name,format"): Rows & { eq(column: "id", value: string): { maybeSingle(): Rows } };
    insert(row: { name: string; format: MatchFormat }): { select(columns: "id,name,format"): { single(): Rows } };
  };
}

function summarize(row: unknown): TeamSummary {
  const summary = toTeamSummary(row);
  if (!summary.ok) throw new Error("Malformed team row");
  return summary.value;
}

export function createTeamCatalog(client: TeamCatalogClient): TeamCatalog {
  return {
    async listAll() {
      const { data, error } = await client.from("teams").select("id,name,format");
      if (error) throw new Error("Could not load teams");
      return (Array.isArray(data) ? data : []).map(summarize);
    },

    async find(teamId) {
      const { data, error } = await client.from("teams").select("id,name,format").eq("id", teamId).maybeSingle();
      if (error) throw new Error("Could not load the team");
      return data === null ? null : summarize(data);
    },

    async create(input) {
      const { data, error } = await client
        .from("teams")
        .insert({ name: input.name, format: input.format })
        .select("id,name,format")
        .single();
      if (error) throw new Error("Could not create the team");
      return summarize(data);
    },
  };
}
