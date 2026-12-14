import "server-only";

import type { TeamDirectory } from "@/application/access/ports";
import { toTeamSummary, type TeamSummary } from "@/application/access/team-summary";

/** The slice of the session client the directory needs. */
export interface DirectoryClient {
  from(table: "memberships"): {
    select(columns: "teams(id,name,format)"): {
      eq(column: "user_id", value: string): PromiseLike<{ data: unknown; error: unknown }>;
    };
  };
}

/** Reads through the caller's session, so RLS decides what comes back; the membership filter is explicit (TA-4). */
export function createTeamDirectory(client: DirectoryClient): TeamDirectory {
  return {
    async listMine(userId) {
      const { data, error } = await client.from("memberships").select("teams(id,name,format)").eq("user_id", userId);
      if (error) throw new Error("Could not load teams");

      const teams: TeamSummary[] = [];
      for (const row of (data as { teams: unknown }[] | null) ?? []) {
        if (row.teams === null) continue;
        const summary = toTeamSummary(row.teams);
        if (!summary.ok) throw new Error("Malformed team row");
        teams.push(summary.value);
      }
      return teams.sort((a, b) => a.name.localeCompare(b.name, "es"));
    },
  };
}
