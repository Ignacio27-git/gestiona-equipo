import { describe, expect, it } from "vitest";

import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createFamilyCalendarSource } from "@/infrastructure/supabase/family-calendar-source";

const HASH = "cd".repeat(32);

function source(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { source: createFamilyCalendarSource(fake.client), calls: fake.calls };
}

const rpcResult = {
  team_name: "Benjamín",
  matches: [
    { match_date: "2026-12-28", kickoff_at: null, opponent: "Late FC", is_home: true, round: null, competition: null },
    {
      match_date: "2026-12-28",
      kickoff_at: "2026-12-28T09:00:00+00:00",
      opponent: "Early FC",
      is_home: false,
      round: 7,
      competition: "4ª Andaluza",
    },
  ],
};

describe("read", () => {
  it("calls the narrow RPC with the hash only", async () => {
    const { source: calendar, calls } = source(() => ({ data: rpcResult, error: null }));

    await calendar.read(HASH);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.root).toEqual(["rpc", "family_calendar", { p_token_hash: HASH }]);
  });

  it("maps the document, using the RPC position as the id so ties keep the database order", async () => {
    const { source: calendar } = source(() => ({ data: rpcResult, error: null }));

    expect(await calendar.read(HASH)).toEqual({
      teamName: "Benjamín",
      matches: [
        { id: "000000", date: "2026-12-28", kickoffAt: null, opponent: "Late FC", isHome: true, round: null, competition: null },
        {
          id: "000001",
          date: "2026-12-28",
          kickoffAt: Date.UTC(2026, 11, 28, 9),
          opponent: "Early FC",
          isHome: false,
          round: 7,
          competition: "4ª Andaluza",
        },
      ],
    });
  });

  it("orders ids so that the tenth match sorts after the ninth (ordinals are zero-padded)", async () => {
    const matches = Array.from({ length: 11 }, (_, i) => ({ ...rpcResult.matches[0], opponent: `M${i}` }));
    const { source: calendar } = source(() => ({ data: { team_name: "T", matches }, error: null }));

    const ids = (await calendar.read(HASH))?.matches.map((m) => m.id) ?? [];

    expect(ids).toHaveLength(11);
    expect([...ids].sort()).toEqual(ids);
  });

  it("returns an empty list for a team with a link and no matches", async () => {
    const { source: calendar } = source(() => ({ data: { team_name: "Benjamín", matches: [] }, error: null }));

    expect(await calendar.read(HASH)).toEqual({ teamName: "Benjamín", matches: [] });
  });

  it("answers null when the RPC returns null (unknown, rotated, deleted or malformed hash)", async () => {
    const { source: calendar } = source(() => ({ data: null, error: null }));

    expect(await calendar.read(HASH)).toBeNull();
  });

  it("throws a generic error when the RPC fails, so an outage is not shown as an unknown link", async () => {
    const { source: calendar } = source(() => ({ data: null, error: { code: "XX000", message: "db host secret" } }));

    await expect(calendar.read(HASH)).rejects.toThrow("Could not load the family calendar");
  });

  it("throws on a malformed document instead of rendering guesses", async () => {
    for (const data of [
      "text",
      { team_name: 5, matches: [] },
      { team_name: "T", matches: "no" },
      { team_name: "T", matches: [{ ...rpcResult.matches[0], is_home: "yes" }] },
      { team_name: "T", matches: [{ ...rpcResult.matches[0], kickoff_at: "not a date" }] },
      { team_name: "T", matches: [{ ...rpcResult.matches[0], opponent: null }] },
    ]) {
      const { source: calendar } = source(() => ({ data, error: null }));
      await expect(calendar.read(HASH)).rejects.toThrow("Malformed family calendar");
    }
  });
});
