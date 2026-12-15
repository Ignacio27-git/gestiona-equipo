import { describe, expect, it } from "vitest";

import { createInMemoryTeam } from "@/infrastructure/memory/in-memory-team";
import { FORMAT_PRESETS, type MatchFormat } from "@/domain/team";

import { loadTeam, saveTeamSettings } from "./team-settings";

const admin = { userId: "u-admin", isClubAdmin: true };
const coach = { userId: "u-coach", isClubAdmin: false };

async function setup(options: Parameters<typeof createInMemoryTeam>[0] = {}) {
  const memory = createInMemoryTeam(options);
  const { teamId } = await memory.seedTeam("Benjamín");
  return { ...memory, teamId };
}

describe("loadTeam", () => {
  it("returns the team with its active and archived kits to any member", async () => {
    const { deps, teamId } = await setup();

    const result = await loadTeam(deps, coach, teamId);

    expect(result.ok && result.value.name).toBe("Benjamín");
    expect(result.ok && result.value.kits.map((kit) => kit.name)).toEqual(["Home"]);
  });

  it("answers not-found when the viewer cannot see the team", async () => {
    const { deps, teamId } = await setup({ visibleTeams: [] });

    expect(await loadTeam(deps, coach, teamId)).toEqual({ ok: false, error: { kind: "not-found" } });
  });

  it("answers unauthenticated without a viewer and unavailable when a port throws", async () => {
    const { deps, teamId } = await setup();
    expect(await loadTeam(deps, null, teamId)).toEqual({ ok: false, error: { kind: "unauthenticated" } });

    const failing = await setup({ failWith: new Error("db password leaked") });
    expect(await loadTeam(failing.deps, coach, failing.teamId)).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});

describe("saveTeamSettings", () => {
  const format: MatchFormat = { ...FORMAT_PRESETS.F8, periodMinutes: 25 };

  it("lets the club admin change name and format", async () => {
    const { deps, teamId, team } = await setup();

    expect(await saveTeamSettings(deps, admin, { teamId, name: " Alevín ", format })).toEqual({ ok: true, value: undefined });

    const stored = await team.load(teamId);
    expect(stored?.name).toBe("Alevín");
    expect(stored?.format).toEqual(format);
  });

  it("refuses a coach as forbidden and persists nothing (S-TFS-2)", async () => {
    const { deps, teamId, team, calls } = await setup();
    const before = calls();

    expect(await saveTeamSettings(deps, coach, { teamId, name: "Hacked", format })).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });

    expect(calls()).toBe(before);
    expect((await team.load(teamId))?.name).toBe("Benjamín");
  });

  it("returns the domain error code for an out-of-range format and persists nothing (S-TFS-3)", async () => {
    const { deps, teamId, team } = await setup();

    const result = await saveTeamSettings(deps, admin, { teamId, name: "Alevín", format: { ...format, periods: 9 } });

    expect(result).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "periods", code: "out-of-range", min: 1, max: 4 }] },
    });
    expect((await team.load(teamId))?.name).toBe("Benjamín");
  });

  it.each([9, Number.NaN])("refuses %s players on the field as a field error and persists nothing", async (playersOnField) => {
    const { deps, teamId, team } = await setup();

    const result = await saveTeamSettings(deps, admin, { teamId, name: "Alevín", format: { ...format, playersOnField } });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatchObject({ kind: "invalid", issues: [{ field: "playersOnField" }] });
    expect((await team.load(teamId))?.name).toBe("Benjamín");
  });

  it("aggregates a missing name with a missing format", async () => {
    const { deps, teamId } = await setup();

    const result = await saveTeamSettings(deps, admin, { teamId, name: "  ", format: undefined });

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "invalid",
        issues: [
          { field: "name", code: "required" },
          { field: "format", code: "required" },
        ],
      },
    });
  });

  it.each<[string, MatchFormat["substitutions"]["maxSubstitutions"]]>([
    ["unlimited", { kind: "unlimited" }],
    ["limited", { kind: "limited", max: 4 }],
    ["unset", { kind: "unset" }],
  ])("round-trips the %s substitution limit (S-TFS-4)", async (_label, maxSubstitutions) => {
    const { deps, teamId, team } = await setup();
    const wanted: MatchFormat = { ...format, substitutions: { reentry: false, maxSubstitutions } };

    expect((await saveTeamSettings(deps, admin, { teamId, name: "Alevín", format: wanted })).ok).toBe(true);

    expect((await team.load(teamId))?.format).toEqual(wanted);
  });

  it("answers not-found for a team the admin cannot load", async () => {
    const { deps } = await setup();

    expect(
      await saveTeamSettings(deps, admin, { teamId: "11111111-1111-4111-8111-111111111111", name: "A", format }),
    ).toEqual({ ok: false, error: { kind: "not-found" } });
  });
});
