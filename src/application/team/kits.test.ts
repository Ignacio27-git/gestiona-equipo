import { describe, expect, it } from "vitest";

import { createInMemoryTeam } from "@/infrastructure/memory/in-memory-team";

import { addTeamKit, archiveTeamKit, renameTeamKit, restoreTeamKit } from "./kits";

const coach = { userId: "u-coach", isClubAdmin: false };

async function setup(options: Parameters<typeof createInMemoryTeam>[0] = {}, kitName: string | null = "Home") {
  const memory = createInMemoryTeam(options);
  const seeded = await memory.seedTeam("Benjamín", { kitName });
  return { ...memory, ...seeded };
}

const kitNames = async (team: Awaited<ReturnType<typeof setup>>["team"], teamId: string) =>
  (await team.load(teamId))?.kits.map((kit) => kit.name);

describe("addTeamKit", () => {
  it("adds a kit with a generated id for a member", async () => {
    const { deps, team, teamId } = await setup();

    expect((await addTeamKit(deps, coach, { teamId, name: " Away " })).ok).toBe(true);

    expect(await kitNames(team, teamId)).toEqual(["Home", "Away"]);
  });

  it("adds the first kit of a legacy team without kits (S-SMU-8)", async () => {
    const { deps, team, teamId } = await setup({}, null);
    expect(await kitNames(team, teamId)).toEqual([]);

    expect((await addTeamKit(deps, coach, { teamId, name: "Home" })).ok).toBe(true);

    expect(await kitNames(team, teamId)).toEqual(["Home"]);
  });

  it("rejects a duplicate name case-insensitively with the closed code and keeps the team unchanged", async () => {
    const { deps, team, teamId } = await setup();

    const result = await addTeamKit(deps, coach, { teamId, name: " HOME " });

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.kind === "invalid" && result.error.issues.map((i) => [i.field, i.code])).toEqual([
      ["kits.name", "duplicate"],
    ]);
    expect(await kitNames(team, teamId)).toEqual(["Home"]);
  });

  it("rejects a blank name as required", async () => {
    const { deps, teamId } = await setup();

    const result = await addTeamKit(deps, coach, { teamId, name: "  " });

    expect(!result.ok && result.error.kind === "invalid" && result.error.issues.map((i) => [i.field, i.code])).toEqual([
      ["kits.name", "required"],
    ]);
  });

  it("answers not-found for a team the viewer cannot see, writing nothing", async () => {
    const { deps, teamId, squad } = await setup({ visibleTeams: [] });

    expect(await addTeamKit(deps, coach, { teamId, name: "Away" })).toEqual({ ok: false, error: { kind: "not-found" } });
    expect((await squad.listPlayers(teamId, { archived: false })).length).toBe(0);
  });
});

describe("renameTeamKit", () => {
  it("renames a kit and refuses the name of another active kit", async () => {
    const { deps, team, teamId, kitId } = await setup();
    await addTeamKit(deps, coach, { teamId, name: "Away" });

    expect((await renameTeamKit(deps, coach, { teamId, kitId, name: "Primary" })).ok).toBe(true);
    expect(await kitNames(team, teamId)).toEqual(["Primary", "Away"]);

    const clash = await renameTeamKit(deps, coach, { teamId, kitId, name: "away" });
    expect(!clash.ok && clash.error.kind).toBe("invalid");
  });
});

describe("archiveTeamKit and restoreTeamKit", () => {
  it("archives a kit, shows it as archived and restores it", async () => {
    const { deps, team, teamId } = await setup();
    await addTeamKit(deps, coach, { teamId, name: "Away" });
    const away = (await team.load(teamId))?.kits[1];

    expect((await archiveTeamKit(deps, coach, { teamId, kitId: away?.id })).ok).toBe(true);
    expect(await kitNames(team, teamId)).toEqual(["Home"]);
    expect((await team.load(teamId))?.archivedKits).toEqual([away]);

    expect((await restoreTeamKit(deps, coach, { teamId, kitId: away?.id })).ok).toBe(true);
    expect(await kitNames(team, teamId)).toEqual(["Home", "Away"]);
  });

  it("refuses to archive the last active kit as kits out-of-range", async () => {
    const { deps, teamId, kitId } = await setup();

    expect(await archiveTeamKit(deps, coach, { teamId, kitId })).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "kits", code: "out-of-range", min: 1 }] },
    });
  });

  it("rejects an unknown kit id when archiving and when restoring", async () => {
    const { deps, teamId } = await setup();
    const issue = [{ field: "kitId", code: "unknown-kit", kitId: "nope" }];

    expect(await archiveTeamKit(deps, coach, { teamId, kitId: "nope" })).toEqual({ ok: false, error: { kind: "invalid", issues: issue } });
    expect(await restoreTeamKit(deps, coach, { teamId, kitId: "nope" })).toEqual({ ok: false, error: { kind: "invalid", issues: issue } });
  });

  it("refuses to restore a kit whose name an active kit now uses, with the duplicate code", async () => {
    const { deps, team, teamId } = await setup();
    await addTeamKit(deps, coach, { teamId, name: "Away" });
    const away = (await team.load(teamId))?.kits[1];
    await archiveTeamKit(deps, coach, { teamId, kitId: away?.id });
    await addTeamKit(deps, coach, { teamId, name: "Away" });

    const result = await restoreTeamKit(deps, coach, { teamId, kitId: away?.id });

    expect(!result.ok && result.error.kind === "invalid" && result.error.issues.map((i) => [i.field, i.code])).toEqual([
      ["kits.name", "duplicate"],
    ]);
  });
});
