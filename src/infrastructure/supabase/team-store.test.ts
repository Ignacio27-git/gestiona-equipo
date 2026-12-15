import { describe, expect, it } from "vitest";

import { FORMAT_PRESETS } from "@/domain/team";
import { createTeamStore } from "@/infrastructure/supabase/team-store";
import { fakeSupabase, type RecordedCall } from "@/infrastructure/supabase/fake-client";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const teamRow = { id: TEAM, name: "Benjamín", format: FORMAT_PRESETS.F7 };
const kitRows = [
  { id: "k1", name: "Home", archived_at: null },
  { id: "k2", name: "Away", archived_at: "2026-12-01T10:00:00Z" },
  { id: "k3", name: "Third", archived_at: null },
];

const table = (call: RecordedCall) => call.root[1];

function store(overrides: { team?: unknown; kits?: unknown; teamError?: unknown; kitsError?: unknown; updated?: unknown; updateError?: unknown } = {}) {
  return fakeSupabase((call) => {
    const isUpdate = call.steps.some(([name]) => name === "update");
    if (table(call) === "teams" && isUpdate) return { data: overrides.updated ?? [{ id: TEAM }], error: overrides.updateError ?? null };
    if (table(call) === "teams") return { data: "team" in overrides ? overrides.team : teamRow, error: overrides.teamError ?? null };
    return { data: overrides.kits ?? kitRows, error: overrides.kitsError ?? null };
  });
}

describe("createTeamStore.load", () => {
  it("returns the team with its active and archived kits in order", async () => {
    const { client, calls } = store();

    const details = await createTeamStore(client).load(TEAM);

    expect(details).toEqual({
      id: TEAM,
      name: "Benjamín",
      format: FORMAT_PRESETS.F7,
      kits: [
        { id: "k1", name: "Home" },
        { id: "k3", name: "Third" },
      ],
      archivedKits: [{ id: "k2", name: "Away" }],
    });
    expect(calls[0]?.steps).toContainEqual(["eq", "id", TEAM]);
    expect(calls[1]?.steps).toContainEqual(["eq", "team_id", TEAM]);
  });

  it("answers null when the team is hidden by RLS or missing, without reading kits", async () => {
    const { client, calls } = store({ team: null });

    expect(await createTeamStore(client).load(TEAM)).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("throws on read errors and on malformed rows, without echoing backend text", async () => {
    await expect(createTeamStore(store({ teamError: { message: "secret" } }).client).load(TEAM)).rejects.toThrow("Could not load the team");
    await expect(createTeamStore(store({ kitsError: { code: "x" } }).client).load(TEAM)).rejects.toThrow("Could not load the team");
    await expect(createTeamStore(store({ kits: [{ id: 3 }] }).client).load(TEAM)).rejects.toThrow("Malformed kit row");
    await expect(createTeamStore(store({ team: { id: TEAM, name: "", format: {} } }).client).load(TEAM)).rejects.toThrow("Malformed team row");
  });
});

describe("createTeamStore.load stored players on field", () => {
  it.each([7, 8, 11])("loads a stored format with %i players on the field", async (playersOnField) => {
    const format = { ...FORMAT_PRESETS.F7, playersOnField };
    const { client } = store({ team: { ...teamRow, format } });

    expect((await createTeamStore(client).load(TEAM))?.format).toEqual(format);
  });

  it("rejects a stored format outside 7, 8 and 11 like any malformed team row", async () => {
    const format = { ...FORMAT_PRESETS.F7, playersOnField: 9 };
    const { client } = store({ team: { ...teamRow, format } });

    await expect(createTeamStore(client).load(TEAM)).rejects.toThrow("Malformed team row");
  });
});

describe("createTeamStore.updateSettings", () => {
  const settings = { name: "Alevín", format: FORMAT_PRESETS.F8 };

  it("updates name and format of that team only", async () => {
    const { client, calls } = store();

    await createTeamStore(client).updateSettings(TEAM, settings);

    expect(calls[0]?.steps).toContainEqual(["update", settings]);
    expect(calls[0]?.steps).toContainEqual(["eq", "id", TEAM]);
  });

  it("throws when the database refuses, and when RLS lets no row through", async () => {
    await expect(createTeamStore(store({ updateError: { code: "42501" } }).client).updateSettings(TEAM, settings)).rejects.toThrow(
      "Could not update the team",
    );
    await expect(createTeamStore(store({ updated: [] }).client).updateSettings(TEAM, settings)).rejects.toThrow(
      "Could not update the team",
    );
  });
});
