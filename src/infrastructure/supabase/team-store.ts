import "server-only";

import { toTeamSummary } from "@/application/access/team-summary";
import type { TeamDetails, TeamStore } from "@/application/team/ports";
import type { Kit } from "@/domain/team";

import { rowsOf, type QueryClient } from "./query-types";

/** Reads one team and its kits, and updates its settings, under the caller's session: RLS decides what is visible. */
export function createTeamStore(client: QueryClient): TeamStore {
  return {
    async load(teamId) {
      const team = await client.from("teams").select("id,name,format").eq("id", teamId).maybeSingle();
      if (team.error) throw new Error("Could not load the team");
      if (team.data === null || team.data === undefined) return null;
      const summary = toTeamSummary(team.data);
      if (!summary.ok) throw new Error("Malformed team row");

      const kits = await client
        .from("kits")
        .select("id,name,archived_at")
        .eq("team_id", teamId)
        .order("created_at", { ascending: true });
      if (kits.error) throw new Error("Could not load the team");

      const active: Kit[] = [];
      const archivedKits: Kit[] = [];
      for (const row of rowsOf(kits.data)) {
        if (typeof row.id !== "string" || typeof row.name !== "string") throw new Error("Malformed kit row");
        (row.archived_at === null ? active : archivedKits).push({ id: row.id, name: row.name });
      }
      const details: TeamDetails = { ...summary.value, kits: active, archivedKits };
      return details;
    },

    async updateSettings(teamId, settings) {
      const { data, error } = await client
        .from("teams")
        .update({ name: settings.name, format: settings.format })
        .eq("id", teamId)
        .select("id");
      // RLS turns a refused update into zero rows, not an error: never report that as saved.
      if (error || rowsOf(data).length === 0) throw new Error("Could not update the team");
    },
  };
}
