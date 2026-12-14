import { describe, expect, it } from "vitest";

import { createMatch, type Match } from "@/domain/match";
import { FORMAT_PRESETS } from "@/domain/team";
import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createMatchStore } from "@/infrastructure/supabase/match-store";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const MATCH_ID = "10000000-0000-4000-8000-000000000001";
const KIT = "c1000000-0000-4000-8000-000000000001";
const KICKOFF = Date.UTC(2026, 11, 20, 15, 0);

const timedRow = {
  id: MATCH_ID,
  team_id: TEAM,
  opponent: "Betis",
  is_home: false,
  kit_id: KIT,
  match_date: "2026-12-20",
  kickoff_at: "2026-12-20T15:00:00+00:00",
  round: 7,
  competition: "Liga",
  format: FORMAT_PRESETS.F7,
  archived_at: null,
};
const dateOnlyRow = { ...timedRow, kit_id: null, kickoff_at: null, round: null, competition: null, archived_at: "2026-12-21T10:00:00+00:00" };

function build(extra: Partial<Parameters<typeof createMatch>[0]> = {}): Match {
  const result = createMatch({
    id: MATCH_ID,
    teamId: TEAM,
    opponent: "Betis",
    isHome: false,
    kitId: KIT,
    date: "2026-12-20",
    kickoffAt: KICKOFF,
    round: 7,
    competition: "Liga",
    format: FORMAT_PRESETS.F7,
    ...extra,
  });
  if (!result.ok) throw new Error("fixture invalid");
  return result.value;
}

const isUpdate = (call: RecordedCall) => call.steps.some(([name]) => name === "update");
const isInsert = (call: RecordedCall) => call.steps.some(([name]) => name === "insert");

function store(respond: (call: RecordedCall) => Reply = () => ({ data: [], error: null })) {
  const fake = fakeSupabase(respond);
  return { matches: createMatchStore(fake.client), calls: fake.calls };
}

describe("createMatchStore.list", () => {
  it("maps rows of the team to matches and filters active ones by archived_at null", async () => {
    const { matches, calls } = store(() => ({ data: [timedRow], error: null }));

    expect(await matches.list(TEAM, { archived: false })).toEqual([build()]);
    expect(calls[0]?.root).toEqual(["from", "matches"]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
    expect(calls[0]?.steps).toContainEqual(["is", "archived_at", null]);
  });

  it("filters archived ones with a not-null archived_at", async () => {
    const { matches, calls } = store(() => ({ data: [dateOnlyRow], error: null }));

    const [only] = await matches.list(TEAM, { archived: true });

    expect(only).toEqual(build({ kitId: null, kickoffAt: null, round: null, competition: null }));
    expect(calls[0]?.steps).toContainEqual(["not", "archived_at", "is", null]);
  });

  it("throws on read errors and malformed rows without echoing backend text", async () => {
    await expect(store(() => ({ data: null, error: { message: "secret" } })).matches.list(TEAM, { archived: false })).rejects.toThrow(
      "Could not load the matches",
    );
    await expect(
      store(() => ({ data: [{ ...timedRow, opponent: "" }], error: null })).matches.list(TEAM, { archived: false }),
    ).rejects.toThrow("Malformed match row");
    await expect(
      store(() => ({ data: [{ ...timedRow, kickoff_at: "not a date" }], error: null })).matches.list(TEAM, { archived: false }),
    ).rejects.toThrow("Malformed match row");
  });
});

describe("createMatchStore.find", () => {
  it("returns the match with its archive state, null time included", async () => {
    const { matches, calls } = store(() => ({ data: dateOnlyRow, error: null }));

    const found = await matches.find(TEAM, MATCH_ID);

    expect(found?.archived).toBe(true);
    expect(found?.match.kickoffAt).toBeNull();
    expect(calls[0]?.steps).toContainEqual(["eq", "id", MATCH_ID]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
  });

  it("answers null when RLS hides the match or it does not exist", async () => {
    expect(await store(() => ({ data: null, error: null })).matches.find(TEAM, MATCH_ID)).toBeNull();
  });

  it("throws on read errors", async () => {
    await expect(store(() => ({ data: null, error: { code: "x" } })).matches.find(TEAM, MATCH_ID)).rejects.toThrow(
      "Could not load the match",
    );
  });
});

describe("createMatchStore.create and update", () => {
  it("inserts every column, the format as a jsonb snapshot and the kickoff as an ISO instant", async () => {
    const { matches, calls } = store();

    await matches.create(TEAM, build());

    expect(calls[0]?.steps).toContainEqual([
      "insert",
      {
        id: MATCH_ID,
        team_id: TEAM,
        opponent: "Betis",
        is_home: false,
        kit_id: KIT,
        match_date: "2026-12-20",
        kickoff_at: "2026-12-20T15:00:00.000Z",
        round: 7,
        competition: "Liga",
        format: FORMAT_PRESETS.F7,
      },
    ]);
  });

  it("writes nulls for a date-only match", async () => {
    const { matches, calls } = store();

    await matches.create(TEAM, build({ kitId: null, kickoffAt: null, round: null, competition: null }));

    const values = calls[0]?.steps.find(([name]) => name === "insert")?.[1] as Record<string, unknown>;
    expect(values).toMatchObject({ kit_id: null, kickoff_at: null, round: null, competition: null });
  });

  it("throws when the insert is refused", async () => {
    await expect(store(() => ({ data: null, error: { code: "42501" } })).matches.create(TEAM, build())).rejects.toThrow(
      "Could not save the match",
    );
  });

  it("updates only the editable columns of that team's match", async () => {
    const { matches, calls } = store(() => ({ data: [{ id: MATCH_ID }], error: null }));

    await matches.update(TEAM, build({ opponent: "Sevilla" }));

    const values = calls[0]?.steps.find(([name]) => name === "update")?.[1] as Record<string, unknown>;
    expect(Object.keys(values).sort()).toEqual(
      ["competition", "format", "is_home", "kickoff_at", "kit_id", "match_date", "opponent", "round"].sort(),
    );
    expect(values.opponent).toBe("Sevilla");
    expect(calls[0]?.steps).toContainEqual(["eq", "id", MATCH_ID]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
  });

  it("throws when the database refuses, and when RLS lets no row through", async () => {
    await expect(store(() => ({ data: null, error: { code: "42501" } })).matches.update(TEAM, build())).rejects.toThrow(
      "Could not save the match",
    );
    await expect(store(() => ({ data: [], error: null })).matches.update(TEAM, build())).rejects.toThrow("Could not save the match");
  });
});

describe("createMatchStore.archive and restore", () => {
  it("archives only an active match, setting archived_at", async () => {
    const { matches, calls } = store(() => ({ data: [{ id: MATCH_ID }], error: null }));

    await matches.archive(TEAM, MATCH_ID);

    const values = calls[0]?.steps.find(([name]) => name === "update")?.[1] as { archived_at: unknown };
    // The database clock sets the archive time (squad-store convention): the literal "now", not a client date.
    expect(values.archived_at).toBe("now");
    expect(calls[0]?.steps).toContainEqual(["is", "archived_at", null]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
  });

  it("is idempotent when the match is already archived, and throws when it does not exist", async () => {
    const already = store((call) => (isUpdate(call) ? { data: [], error: null } : { data: dateOnlyRow, error: null }));
    await expect(already.matches.archive(TEAM, MATCH_ID)).resolves.toBeUndefined();

    const missing = store((call) => (isUpdate(call) ? { data: [], error: null } : { data: null, error: null }));
    await expect(missing.matches.archive(TEAM, MATCH_ID)).rejects.toThrow("Could not archive the match");
  });

  it("restores by clearing archived_at and throws when no row matches", async () => {
    const { matches, calls } = store(() => ({ data: [{ id: MATCH_ID }], error: null }));
    await matches.restore(TEAM, MATCH_ID);
    expect(calls[0]?.steps).toContainEqual(["update", { archived_at: null }]);

    await expect(store(() => ({ data: [], error: null })).matches.restore(TEAM, MATCH_ID)).rejects.toThrow(
      "Could not restore the match",
    );
  });

  it("throws on database errors", async () => {
    await expect(store(() => ({ data: null, error: { code: "x" } })).matches.archive(TEAM, MATCH_ID)).rejects.toThrow(
      "Could not archive the match",
    );
  });
});

describe("createMatchStore surface", () => {
  it("exposes no delete and never issues a delete call", async () => {
    const { matches, calls } = store(() => ({ data: [{ id: MATCH_ID }], error: null }));

    await matches.create(TEAM, build());
    await matches.update(TEAM, build());
    await matches.archive(TEAM, MATCH_ID);
    await matches.restore(TEAM, MATCH_ID);

    expect(Object.keys(matches).sort()).toEqual(["archive", "create", "find", "list", "restore", "update"]);
    expect(calls.some((call) => call.steps.some(([name]) => name === "delete"))).toBe(false);
    expect(calls.filter(isInsert)).toHaveLength(1);
  });
});
