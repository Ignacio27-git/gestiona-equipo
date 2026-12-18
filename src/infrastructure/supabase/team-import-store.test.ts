import { describe, expect, it } from "vitest";

import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createTeamImportStore } from "@/infrastructure/supabase/team-import-store";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const ROWS = {
  players: [
    { name: "Lucía", sourceRef: "p:lucia" },
    { name: "Marta", sourceRef: "p:marta" },
  ],
  matches: [
    { opponent: "Rival CF", isHome: true, date: "2026-10-04", round: 1, sourceRef: "m:1:h:rival cf" },
    { opponent: "Otro CD", isHome: false, date: "2026-10-11", round: null, sourceRef: null },
  ],
};
const REPLY = { players_added: 2, players_linked: 3, players_skipped: 1, matches_added: 1, matches_linked: 5, matches_skipped: 4 };

function store(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { imports: createTeamImportStore(fake.client), calls: fake.calls };
}

describe("importTeam", () => {
  it("calls the RPC once with snake_case arguments and maps the counts", async () => {
    const { imports, calls } = store(() => ({ data: REPLY, error: null }));

    expect(await imports.importTeam(TEAM, ROWS)).toEqual({
      playersAdded: 2,
      playersLinked: 3,
      playersSkipped: 1,
      matchesAdded: 1,
      matchesLinked: 5,
      matchesSkipped: 4,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.root).toEqual([
      "rpc",
      "import_team_from_source",
      {
        p_team_id: TEAM,
        p_players: [
          { name: "Lucía", source_ref: "p:lucia" },
          { name: "Marta", source_ref: "p:marta" },
        ],
        p_matches: [
          { opponent: "Rival CF", is_home: true, match_date: "2026-10-04", round: 1, source_ref: "m:1:h:rival cf" },
          { opponent: "Otro CD", is_home: false, match_date: "2026-10-11", round: null, source_ref: null },
        ],
      },
    ]);
    expect(calls[0]?.steps).toEqual([]);
  });

  it("throws a generic error on a database error without echoing its text or any name (RI-10)", async () => {
    const { imports } = store(() => ({ data: null, error: { code: "42501", message: "Lucía is secret" } }));

    const failure = await imports.importTeam(TEAM, ROWS).catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe("Could not import the team");
  });

  it.each([
    ["null", null],
    ["a missing key", { players_added: 1 }],
    ["a missing linked key", { players_added: 1, players_skipped: 1, matches_added: 1, matches_skipped: 1 }],
    ["a non-number", { ...REPLY, matches_added: "3" }],
    ["a negative number", { ...REPLY, players_skipped: -1 }],
  ])("throws on a malformed reply (%s)", async (_label, data) => {
    const { imports } = store(() => ({ data, error: null }));

    await expect(imports.importTeam(TEAM, ROWS)).rejects.toThrow("Malformed import reply");
  });
});
