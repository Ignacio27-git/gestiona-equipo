import { describe, expect, it } from "vitest";

import { createInMemoryTeam } from "@/infrastructure/memory/in-memory-team";

import {
  archiveSquadPlayer,
  getSquadPlayer,
  listArchivedPlayers,
  listSquad,
  movePlayer,
  restoreSquadPlayer,
  saveSquadPlayer,
} from "./squad";

const coach = { userId: "u-coach", isClubAdmin: false };

async function setup(options: Parameters<typeof createInMemoryTeam>[0] = {}) {
  const memory = createInMemoryTeam(options);
  const seeded = await memory.seedTeam("Benjamín");
  return { ...memory, ...seeded };
}

type Subject = Awaited<ReturnType<typeof setup>>;

async function add(s: Subject, name: string, extra: { position?: unknown; numbers?: Record<string, unknown> } = {}) {
  const result = await saveSquadPlayer(s.deps, coach, { teamId: s.teamId, name, ...extra });
  if (!result.ok) throw new Error(`save failed: ${JSON.stringify(result.error)}`);
  return result.value.player;
}

const names = (players: readonly { name: string }[]) => players.map((p) => p.name);

describe("saveSquadPlayer", () => {
  it("creates a player with a trimmed name, a position and a number for a kit (S-SMU-1)", async () => {
    const s = await setup();

    const result = await saveSquadPlayer(s.deps, coach, {
      teamId: s.teamId,
      name: "  Lucía ",
      position: "MID",
      numbers: { [s.kitId]: "7" },
    });

    expect(result.ok && result.value.player).toMatchObject({
      name: "Lucía",
      position: "MID",
      shirtNumbers: { [s.kitId]: 7 },
      teamId: s.teamId,
    });
    expect(names(await s.squad.listPlayers(s.teamId, { archived: false }))).toEqual(["Lucía"]);
  });

  it("treats an empty position and empty numbers as not set", async () => {
    const s = await setup();

    const player = await add(s, "Ana", { position: "", numbers: { [s.kitId]: "" } });

    expect(player.position).toBeUndefined();
    expect(player.shirtNumbers).toEqual({});
  });

  it("rejects invalid input with domain codes and persists nothing", async () => {
    const s = await setup();

    const result = await saveSquadPlayer(s.deps, coach, {
      teamId: s.teamId,
      name: " ",
      position: "ST",
      numbers: { [s.kitId]: "0" },
    });

    expect(!result.ok && result.error.kind === "invalid" && result.error.issues.map((i) => [i.field, i.code])).toEqual([
      ["name", "required"],
      ["position", "out-of-range"],
      ["shirtNumber", "out-of-range"],
    ]);
    expect(await s.squad.listPlayers(s.teamId, { archived: false })).toEqual([]);
  });

  it("rejects a number that is not an integer and a kit the team does not have", async () => {
    const s = await setup();

    const result = await saveSquadPlayer(s.deps, coach, {
      teamId: s.teamId,
      name: "Ana",
      numbers: { [s.kitId]: "7.5", other: "3" },
    });

    expect(!result.ok && result.error.kind === "invalid" && result.error.issues.map((i) => i.code)).toEqual([
      "not-integer",
      "unknown-kit",
    ]);
  });

  it("saves a duplicated number anyway and reports the clash as a non-blocking warning (S-SMU-6)", async () => {
    const s = await setup();
    await add(s, "Lucía", { numbers: { [s.kitId]: 9 } });

    const result = await saveSquadPlayer(s.deps, coach, { teamId: s.teamId, name: "Marta", numbers: { [s.kitId]: "9" } });

    expect(result.ok && result.value.clashes).toEqual([{ kitId: s.kitId, number: 9, withPlayers: ["Lucía"] }]);
    expect(names(await s.squad.listPlayers(s.teamId, { archived: false }))).toEqual(["Lucía", "Marta"]);
  });

  it("updates an existing player, clearing a number that is sent empty", async () => {
    const s = await setup();
    const lucia = await add(s, "Lucía", { position: "MID", numbers: { [s.kitId]: 7 } });

    const result = await saveSquadPlayer(s.deps, coach, {
      teamId: s.teamId,
      playerId: lucia.id,
      name: "Lucía R.",
      position: "",
      numbers: { [s.kitId]: "" },
    });

    expect(result.ok).toBe(true);
    const [saved] = await s.squad.listPlayers(s.teamId, { archived: false });
    expect(saved).toEqual({ id: lucia.id, teamId: s.teamId, name: "Lucía R.", shirtNumbers: {} });
  });

  it("answers not-found when updating a player that is not on the team", async () => {
    const s = await setup();

    expect(
      await saveSquadPlayer(s.deps, coach, {
        teamId: s.teamId,
        playerId: "22222222-2222-4222-8222-222222222222",
        name: "Ghost",
      }),
    ).toEqual({ ok: false, error: { kind: "not-found" } });
  });

  it("writes nothing for a viewer who cannot see the team", async () => {
    const s = await setup({ visibleTeams: [] });

    expect(await saveSquadPlayer(s.deps, coach, { teamId: s.teamId, name: "Ana" })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(await s.squad.listPlayers(s.teamId, { archived: false })).toEqual([]);
  });
});

describe("listSquad", () => {
  async function squadOf() {
    const s = await setup();
    await add(s, "Wing", { position: "FWD", numbers: { [s.kitId]: 11 } });
    await add(s, "Keeper", { position: "GK", numbers: { [s.kitId]: 1 } });
    await add(s, "Nobody");
    await add(s, "Middle", { position: "MID", numbers: { [s.kitId]: 8 } });
    return s;
  }

  it("lists in the stored order by default", async () => {
    const s = await squadOf();
    const result = await listSquad(s.deps, coach, { teamId: s.teamId });
    expect(result.ok && names(result.value.players)).toEqual(["Wing", "Keeper", "Nobody", "Middle"]);
    expect(result.ok && result.value.sort).toBe("manual");
  });

  it("sorts by position ascending and descending with players without a position last", async () => {
    const s = await squadOf();
    const asc = await listSquad(s.deps, coach, { teamId: s.teamId, sort: "position" });
    const desc = await listSquad(s.deps, coach, { teamId: s.teamId, sort: "position-desc" });
    expect(asc.ok && names(asc.value.players)).toEqual(["Keeper", "Middle", "Wing", "Nobody"]);
    expect(desc.ok && names(desc.value.players)).toEqual(["Wing", "Middle", "Keeper", "Nobody"]);
  });

  it("sorts by the number of the chosen kit, defaulting to the first active kit", async () => {
    const s = await squadOf();
    const byNumber = await listSquad(s.deps, coach, { teamId: s.teamId, sort: "number" });
    expect(byNumber.ok && names(byNumber.value.players)).toEqual(["Keeper", "Middle", "Wing", "Nobody"]);
    expect(byNumber.ok && byNumber.value.kitId).toBe(s.kitId);
  });

  it("falls back to manual order for an unknown sort value", async () => {
    const s = await squadOf();
    const result = await listSquad(s.deps, coach, { teamId: s.teamId, sort: "nonsense" });
    expect(result.ok && result.value.sort).toBe("manual");
  });
});

describe("archive, restore and move", () => {
  it("archives a player out of the squad and restores her to the same place", async () => {
    const s = await setup();
    await add(s, "A");
    const b = await add(s, "B");
    await add(s, "C");

    expect((await archiveSquadPlayer(s.deps, coach, { teamId: s.teamId, playerId: b.id })).ok).toBe(true);
    const list = await listSquad(s.deps, coach, { teamId: s.teamId });
    expect(list.ok && names(list.value.players)).toEqual(["A", "C"]);
    const archivedList = await listArchivedPlayers(s.deps, coach, { teamId: s.teamId });
    expect(archivedList.ok && names(archivedList.value)).toEqual(["B"]);
    const resolved = await getSquadPlayer(s.deps, coach, { teamId: s.teamId, playerId: b.id });
    expect(resolved.ok && resolved.value.name).toBe("B");

    expect((await restoreSquadPlayer(s.deps, coach, { teamId: s.teamId, playerId: b.id })).ok).toBe(true);
    const back = await listSquad(s.deps, coach, { teamId: s.teamId });
    expect(back.ok && names(back.value.players)).toEqual(["A", "B", "C"]);
  });

  it("answers not-found when archiving or restoring an unknown player", async () => {
    const s = await setup();
    const input = { teamId: s.teamId, playerId: "33333333-3333-4333-8333-333333333333" };

    expect(await archiveSquadPlayer(s.deps, coach, input)).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(await restoreSquadPlayer(s.deps, coach, input)).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(await getSquadPlayer(s.deps, coach, input)).toEqual({ ok: false, error: { kind: "not-found" } });
  });

  it("moves a player up or down and persists the new manual order (S-SMU-4)", async () => {
    const s = await setup();
    await add(s, "A");
    await add(s, "B");
    const c = await add(s, "C");

    expect((await movePlayer(s.deps, coach, { teamId: s.teamId, playerId: c.id, direction: "up" })).ok).toBe(true);
    expect(names(await s.squad.listPlayers(s.teamId, { archived: false }))).toEqual(["A", "C", "B"]);

    await movePlayer(s.deps, coach, { teamId: s.teamId, playerId: c.id, direction: "down" });
    expect(names(await s.squad.listPlayers(s.teamId, { archived: false }))).toEqual(["A", "B", "C"]);
  });

  it("rejects an invalid direction and answers not-found for an unknown player", async () => {
    const s = await setup();
    const a = await add(s, "A");

    const bad = await movePlayer(s.deps, coach, { teamId: s.teamId, playerId: a.id, direction: "sideways" });
    expect(!bad.ok && bad.error.kind).toBe("invalid");
    expect(
      await movePlayer(s.deps, coach, { teamId: s.teamId, playerId: "44444444-4444-4444-8444-444444444444", direction: "up" }),
    ).toEqual({ ok: false, error: { kind: "not-found" } });
  });
});
