import { describe, expect, it } from "vitest";

import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createFamilyCalendarSource } from "@/infrastructure/supabase/family-calendar-source";

const HASH = "cd".repeat(32);

function source(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { source: createFamilyCalendarSource(fake.client), calls: fake.calls };
}

const FORMAT = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 3 } },
};

const rpcResult = {
  team_name: "Benjamín",
  matches: [
    {
      match_date: "2026-12-28",
      kickoff_at: null,
      opponent: "Late FC",
      is_home: true,
      round: null,
      competition: null,
      format: FORMAT,
      events: [],
      guests: [],
    },
    {
      match_date: "2026-12-28",
      kickoff_at: "2026-12-28T09:00:00+00:00",
      opponent: "Early FC",
      is_home: false,
      round: 7,
      competition: "4ª Andaluza",
      format: FORMAT,
      events: [
        { sequence: 1, event: { id: "e1", at: 1000, type: "period-started" } },
        { sequence: 2, event: { id: "e2", at: 2000, type: "goal-scored", scorer: "p-1", minute: { period: 1, minute: 3 } } },
        { sequence: 3, event: { id: "e3", at: 3000, type: "goal-scored", opponentOwnGoal: true } },
        { sequence: 4, event: { id: "e4", at: 4000, type: "opponent-goal-scored" } },
        { sequence: 5, event: { id: "e5", at: 5000, type: "void", targetId: "e2" } },
        { sequence: 6, event: { id: "e6", at: 6000, type: "period-ended" } },
      ],
      guests: [{ id: "g-1", name: "Leo" }],
    },
  ],
  players: [
    { id: "p-1", name: "Ana", numbers: [7, 10] },
    { id: "p-2", name: "Beto", numbers: [] },
  ],
  archived_scorers: [{ id: "p-9", name: "Quique", numbers: [5] }],
};

const withMatch = (patch: Record<string, unknown>) => ({
  ...rpcResult,
  matches: [{ ...(rpcResult.matches[1] as object), ...patch }],
});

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
        {
          id: "000000",
          date: "2026-12-28",
          kickoffAt: null,
          opponent: "Late FC",
          isHome: true,
          round: null,
          competition: null,
          format: FORMAT,
          events: [],
          guests: [],
        },
        {
          id: "000001",
          date: "2026-12-28",
          kickoffAt: Date.UTC(2026, 11, 28, 9),
          opponent: "Early FC",
          isHome: false,
          round: 7,
          competition: "4ª Andaluza",
          format: FORMAT,
          events: [
            { sequence: 1, id: "e1", at: 1000, type: "period-started" },
            { sequence: 2, id: "e2", at: 2000, type: "goal-scored", scorer: "p-1", minute: { period: 1, minute: 3 } },
            { sequence: 3, id: "e3", at: 3000, type: "goal-scored", opponentOwnGoal: true },
            { sequence: 4, id: "e4", at: 4000, type: "opponent-goal-scored" },
            { sequence: 5, id: "e5", at: 5000, type: "void", targetId: "e2" },
            { sequence: 6, id: "e6", at: 6000, type: "period-ended" },
          ],
          guests: [{ id: "g-1", name: "Leo" }],
        },
      ],
      players: [
        { id: "p-1", name: "Ana", numbers: [7, 10] },
        { id: "p-2", name: "Beto", numbers: [] },
      ],
      archivedScorers: [{ id: "p-9", name: "Quique", numbers: [5] }],
    });
  });

  it("orders ids so that the tenth match sorts after the ninth (ordinals are zero-padded)", async () => {
    const matches = Array.from({ length: 11 }, (_, i) => ({ ...rpcResult.matches[0], opponent: `M${i}` }));
    const { source: calendar } = source(() => ({ data: { ...rpcResult, team_name: "T", matches }, error: null }));

    const ids = (await calendar.read(HASH))?.matches.map((m) => m.id) ?? [];

    expect(ids).toHaveLength(11);
    expect([...ids].sort()).toEqual(ids);
  });

  it("returns an empty list for a team with a link and no matches", async () => {
    const { source: calendar } = source(() => ({
      data: { team_name: "Benjamín", matches: [], players: [], archived_scorers: [] },
      error: null,
    }));

    expect(await calendar.read(HASH)).toEqual({ teamName: "Benjamín", matches: [], players: [], archivedScorers: [] });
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
      { ...rpcResult, team_name: 5, matches: [] },
      { ...rpcResult, matches: "no" },
      { ...rpcResult, matches: [{ ...rpcResult.matches[0], is_home: "yes" }] },
      { ...rpcResult, matches: [{ ...rpcResult.matches[0], kickoff_at: "not a date" }] },
      { ...rpcResult, matches: [{ ...rpcResult.matches[0], opponent: null }] },
    ]) {
      const { source: calendar } = source(() => ({ data, error: null }));
      await expect(calendar.read(HASH)).rejects.toThrow("Malformed family calendar");
    }
  });

  it("throws when a key of the new contract is missing", async () => {
    const without = (document: Record<string, unknown>, key: string) =>
      Object.fromEntries(Object.entries(document).filter(([name]) => name !== key));
    const matchWithout = (key: string) => ({ ...rpcResult, matches: [without(rpcResult.matches[1] as Record<string, unknown>, key)] });
    for (const data of [
      without(rpcResult, "players"),
      without(rpcResult, "archived_scorers"),
      matchWithout("format"),
      matchWithout("events"),
      matchWithout("guests"),
    ]) {
      const { source: calendar } = source(() => ({ data, error: null }));
      await expect(calendar.read(HASH)).rejects.toThrow("Malformed family calendar");
    }
  });

  it("throws when the match format does not validate", async () => {
    for (const format of [{ ...FORMAT, periods: 0 }, { playersOnField: 7 }, null, "7", [], { ...FORMAT, playersOnField: 6 }]) {
      const { source: calendar } = source(() => ({ data: withMatch({ format }), error: null }));
      await expect(calendar.read(HASH)).rejects.toThrow("Malformed family calendar");
    }
  });

  it("throws on an event type outside the whitelist, however well formed", async () => {
    for (const type of ["lineup-set", "substitution", "late-substitution", "bench-player-added", "player-moved", "mystery"]) {
      const events = [{ sequence: 1, event: { id: "x", at: 1, type } }];
      const { source: calendar } = source(() => ({ data: withMatch({ events }), error: null }));
      await expect(calendar.read(HASH)).rejects.toThrow("Malformed family calendar");
    }
  });

  it("throws on a malformed event row", async () => {
    for (const events of [
      "no",
      [{ event: { id: "x", at: 1, type: "period-started" } }],
      [{ sequence: 1.5, event: { id: "x", at: 1, type: "period-started" } }],
      [{ sequence: 1, event: { at: 1, type: "period-started" } }],
      [{ sequence: 1, event: { id: "x", at: "1", type: "period-started" } }],
      [{ sequence: 1, event: { id: "x", at: 1, type: "void" } }],
      [{ sequence: 1, event: { id: "x", at: 1, type: "goal-scored", scorer: 5 } }],
      [{ sequence: 1, event: { id: "x", at: 1, type: "goal-scored", minute: { period: 1 } } }],
      [{ sequence: 1, event: { id: "x", at: 1, type: "goal-scored", opponentOwnGoal: "yes" } }],
    ]) {
      const { source: calendar } = source(() => ({ data: withMatch({ events }), error: null }));
      await expect(calendar.read(HASH)).rejects.toThrow("Malformed family calendar");
    }
  });

  it("throws on a malformed guest, player or archived scorer", async () => {
    for (const data of [
      withMatch({ guests: [{ id: "g", name: 5 }] }),
      withMatch({ guests: [{ name: "Leo" }] }),
      { ...rpcResult, players: [{ id: "p", name: "Ana", numbers: "7" }] },
      { ...rpcResult, players: [{ id: "p", name: "Ana", numbers: [7.5] }] },
      { ...rpcResult, players: [{ name: "Ana", numbers: [] }] },
      { ...rpcResult, archived_scorers: [{ id: "p", name: null, numbers: [] }] },
    ]) {
      const { source: calendar } = source(() => ({ data, error: null }));
      await expect(calendar.read(HASH)).rejects.toThrow("Malformed family calendar");
    }
  });

  it("copies only the whitelisted keys of an event, whatever else the document carries", async () => {
    const events = [{ sequence: 1, event: { id: "e1", at: 1000, type: "period-started", secret: "x", playerId: "p-1" } }];
    const { source: calendar } = source(() => ({ data: withMatch({ events }), error: null }));

    const data = await calendar.read(HASH);

    expect(data?.matches[0]?.events).toEqual([{ sequence: 1, id: "e1", at: 1000, type: "period-started" }]);
  });
});
