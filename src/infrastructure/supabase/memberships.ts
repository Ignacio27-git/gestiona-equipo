import "server-only";

import type { CoachRef, Memberships } from "@/application/access/admin-ports";

type Done = PromiseLike<{ error: { code?: string } | null }>;
type Rows = PromiseLike<{ data: unknown; error: unknown }>;

/** The slice of the admin's own session client the memberships adapter uses; RLS decides what is allowed. */
export interface MembershipsClient {
  from(table: "memberships"): {
    select(columns: "user_id"): { eq(column: "team_id", value: string): Rows };
    insert(row: { team_id: string; user_id: string }): Done;
    delete(): { eq(column: "team_id", value: string): { eq(column: "user_id", value: string): Done } };
  };
  from(table: "profiles"): {
    select(columns: "user_id,display_name"): { in(column: "user_id", values: string[]): Rows };
  };
}

const UNIQUE_VIOLATION = "23505";

function rowsOf(data: unknown): Record<string, unknown>[] {
  return Array.isArray(data) ? data.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null) : [];
}

export function createMemberships(client: MembershipsClient): Memberships {
  return {
    async listForTeam(teamId) {
      const members = await client.from("memberships").select("user_id").eq("team_id", teamId);
      if (members.error) throw new Error("Could not load the team's coaches");
      const ids = rowsOf(members.data).flatMap((row) => (typeof row.user_id === "string" ? [row.user_id] : []));
      if (ids.length === 0) return [];

      const profiles = await client.from("profiles").select("user_id,display_name").in("user_id", ids);
      if (profiles.error) throw new Error("Could not load the team's coaches");
      const names = new Map(
        rowsOf(profiles.data).flatMap((row) =>
          typeof row.user_id === "string" && typeof row.display_name === "string" ? [[row.user_id, row.display_name] as const] : [],
        ),
      );
      const coaches: CoachRef[] = ids.map((userId) => ({ userId, displayName: names.get(userId) ?? userId }));
      return coaches.sort((a, b) => a.displayName.localeCompare(b.displayName, "es"));
    },

    async assign(teamId, userId) {
      const { error } = await client.from("memberships").insert({ team_id: teamId, user_id: userId });
      // Already a member: the goal is met (S-CA-8).
      if (error && error.code !== UNIQUE_VIOLATION) throw new Error("Could not assign the coach");
    },

    async remove(teamId, userId) {
      const { error } = await client.from("memberships").delete().eq("team_id", teamId).eq("user_id", userId);
      if (error) throw new Error("Could not remove the coach");
    },
  };
}
