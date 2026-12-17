import "server-only";

import type { TeamSourceLinks } from "@/application/access/admin-ports";
import { SourceAlreadyRegistered } from "@/application/importer/source-registration";
import type { TeamSourceStore } from "@/application/importer/team-importer";

import { UNIQUE_VIOLATION, type QueryClient } from "./query-types";

/**
 * Reads and inserts the RFAF links of a team under the admin's own session (RLS: admin only). It never
 * updates, upserts or deletes: editing the links is step 3.3 and has no grant yet (RI-14).
 */
export function createTeamSourceStore(client: QueryClient): TeamSourceStore {
  return {
    async find(teamId) {
      const { data, error } = await client.from("team_sources").select("calendar_url,team_url").eq("team_id", teamId).maybeSingle();
      if (error) throw new Error("Could not load the source links");
      if (data === null || data === undefined) return null;
      const row = data as Record<string, unknown>;
      if (typeof row.calendar_url !== "string" || typeof row.team_url !== "string") throw new Error("Malformed source row");
      const links: TeamSourceLinks = { calendarUrl: row.calendar_url, teamUrl: row.team_url };
      return links;
    },

    async add(teamId, links) {
      const { error } = await client
        .from("team_sources")
        .insert({ team_id: teamId, calendar_url: links.calendarUrl, team_url: links.teamUrl });
      if (error?.code === UNIQUE_VIOLATION) throw new SourceAlreadyRegistered();
      if (error) throw new Error("Could not save the source links");
    },
  };
}
