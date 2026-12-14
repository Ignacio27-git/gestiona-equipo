import { describe, expect, it } from "vitest";

import { createMemberships, type MembershipsClient } from "@/infrastructure/supabase/memberships";

type Result = { data?: unknown; error: { code?: string } | null };

function client(options: { members?: unknown; profiles?: unknown; insert?: Result; remove?: Result; membersError?: Result["error"] }) {
  const log: unknown[][] = [];
  const fake = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: (columns: string) => ({
            in: async (column: string, values: string[]) => {
              log.push(["profiles.in", columns, column, values]);
              return { data: options.profiles ?? [], error: null };
            },
          }),
        };
      }
      return {
        select: (columns: string) => ({
          eq: async (column: string, value: string) => {
            log.push(["memberships.select", columns, column, value]);
            return { data: options.members ?? [], error: options.membersError ?? null };
          },
        }),
        insert: async (row: unknown) => {
          log.push(["memberships.insert", row]);
          return options.insert ?? { error: null };
        },
        delete: () => ({
          eq: (column1: string, value1: string) => ({
            eq: async (column2: string, value2: string) => {
              log.push(["memberships.delete", column1, value1, column2, value2]);
              return options.remove ?? { error: null };
            },
          }),
        }),
      };
    },
  } as unknown as MembershipsClient;
  return { fake, log };
}

describe("createMemberships.listForTeam", () => {
  it("joins the team's member ids with their profile names, sorted by name", async () => {
    const { fake, log } = client({
      members: [{ user_id: "u2" }, { user_id: "u1" }],
      profiles: [
        { user_id: "u2", display_name: "Zoe" },
        { user_id: "u1", display_name: "Ana" },
      ],
    });

    expect(await createMemberships(fake).listForTeam("t1")).toEqual([
      { userId: "u1", displayName: "Ana" },
      { userId: "u2", displayName: "Zoe" },
    ]);
    expect(log).toEqual([
      ["memberships.select", "user_id", "team_id", "t1"],
      ["profiles.in", "user_id,display_name", "user_id", ["u2", "u1"]],
    ]);
  });

  it("does not query profiles for a team without members", async () => {
    const { fake, log } = client({ members: [] });

    expect(await createMemberships(fake).listForTeam("t1")).toEqual([]);
    expect(log).toEqual([["memberships.select", "user_id", "team_id", "t1"]]);
  });

  it("falls back to the id when a profile row is missing, and throws when the read fails", async () => {
    const { fake } = client({ members: [{ user_id: "u9" }], profiles: [] });
    expect(await createMemberships(fake).listForTeam("t1")).toEqual([{ userId: "u9", displayName: "u9" }]);

    const failing = client({ membersError: { code: "42501" } });
    await expect(createMemberships(failing.fake).listForTeam("t1")).rejects.toThrow("Could not load the team's coaches");
  });
});

describe("createMemberships.assign / remove", () => {
  it("inserts the membership under the caller's session", async () => {
    const { fake, log } = client({});

    await createMemberships(fake).assign("t1", "u1");

    expect(log).toEqual([["memberships.insert", { team_id: "t1", user_id: "u1" }]]);
  });

  it("treats a duplicate membership as success (S-CA-8) and any other failure as an error", async () => {
    const duplicate = client({ insert: { error: { code: "23505" } } });
    await expect(createMemberships(duplicate.fake).assign("t1", "u1")).resolves.toBeUndefined();

    const denied = client({ insert: { error: { code: "42501" } } });
    await expect(createMemberships(denied.fake).assign("t1", "u1")).rejects.toThrow("Could not assign the coach");
  });

  it("deletes by team and user, and throws when RLS or the database refuses", async () => {
    const ok = client({});
    await createMemberships(ok.fake).remove("t1", "u1");
    expect(ok.log).toEqual([["memberships.delete", "team_id", "t1", "user_id", "u1"]]);

    const denied = client({ remove: { error: { code: "42501" } } });
    await expect(createMemberships(denied.fake).remove("t1", "u1")).rejects.toThrow("Could not remove the coach");
  });
});
