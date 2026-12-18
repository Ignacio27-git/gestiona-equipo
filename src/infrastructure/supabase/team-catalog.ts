import "server-only";

import type { TeamCatalog } from "@/application/access/admin-ports";
import { toTeamSummary, type TeamSummary } from "@/application/access/team-summary";
import type { MatchFormat } from "@/domain/team";

type Rows = PromiseLike<{ data: unknown; error: unknown }>;

/** The slice of the admin's own session client the catalog uses; RLS lets an admin read and create every team. */
export interface TeamCatalogClient {
  from(table: "teams"): {
    select(columns: "id,name,format"): Rows & { eq(column: "id", value: string): { maybeSingle(): Rows } };
  };
  rpc(fn: "create_team", args: { p_name: string; p_format: MatchFormat; p_kit_name: string }): Rows;
  rpc(
    fn: "create_team_with_source",
    args: { p_name: string; p_format: MatchFormat; p_kit_name: string; p_calendar_url: string; p_team_url: string },
  ): Rows;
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
      // One RPC creates the team and its first kit in one transaction, or neither (SMU-6).
      const { data, error } = await client.rpc("create_team", {
        p_name: input.name,
        p_format: input.format,
        p_kit_name: input.kitName,
      });
      if (error) throw new Error("Could not create the team");
      return summarize(data);
    },

    async createWithSource(input) {
      // Team, first kit and source links in one transaction: all three rows or none.
      const { data, error } = await client.rpc("create_team_with_source", {
        p_name: input.name,
        p_format: input.format,
        p_kit_name: input.kitName,
        p_calendar_url: input.source.calendarUrl,
        p_team_url: input.source.teamUrl,
      });
      if (error) throw new Error("Could not create the team");
      return summarize(data);
    },
  };
}
