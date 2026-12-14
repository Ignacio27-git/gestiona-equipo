import { describe, expect, it } from "vitest";

import { FORMAT_PRESETS } from "@/domain/team";
import { createTeamDirectory, type DirectoryClient } from "@/infrastructure/supabase/team-directory";

function client(result: { data: unknown; error: unknown }) {
  const calls: { table?: string; columns?: string; filter?: [string, string] } = {};
  const fake: DirectoryClient = {
    from(table) {
      calls.table = table;
      return {
        select(columns) {
          calls.columns = columns;
          return {
            eq: async (column, value) => {
              calls.filter = [column, value];
              return result;
            },
          };
        },
      };
    },
  };
  return { fake, calls };
}

const row = (id: string, name: string) => ({ teams: { id, name, format: FORMAT_PRESETS.F7 } });

describe("createTeamDirectory.listMine", () => {
  it("queries the user's memberships with the embedded team", async () => {
    const { fake, calls } = client({ data: [row("t1", "Benjamín A")], error: null });

    await createTeamDirectory(fake).listMine("coachA");

    expect(calls).toEqual({ table: "memberships", columns: "teams(id,name,format)", filter: ["user_id", "coachA"] });
  });

  it("maps rows to summaries sorted by name", async () => {
    const { fake } = client({ data: [row("t2", "Zeta"), row("t1", "Alevín")], error: null });

    const teams = await createTeamDirectory(fake).listMine("coachA");

    expect(teams.map((team) => team.name)).toEqual(["Alevín", "Zeta"]);
    expect(teams[0]).toEqual({ id: "t1", name: "Alevín", format: FORMAT_PRESETS.F7 });
  });

  it("skips memberships whose team RLS hides and returns an empty list for no rows", async () => {
    const hidden = client({ data: [{ teams: null }, row("t1", "Visible")], error: null });
    expect(await createTeamDirectory(hidden.fake).listMine("u")).toHaveLength(1);

    const none = client({ data: [], error: null });
    expect(await createTeamDirectory(none.fake).listMine("u")).toEqual([]);
  });

  it("throws when the query fails and when a row is malformed", async () => {
    const failing = client({ data: null, error: { message: "permission denied" } });
    await expect(createTeamDirectory(failing.fake).listMine("u")).rejects.toThrow("Could not load teams");

    const bad = client({ data: [{ teams: { id: "t1", name: "", format: FORMAT_PRESETS.F7 } }], error: null });
    await expect(createTeamDirectory(bad.fake).listMine("u")).rejects.toThrow("Malformed team row");
  });
});
