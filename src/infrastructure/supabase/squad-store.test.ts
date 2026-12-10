import { describe, expect, it } from "vitest";

import type { Player } from "@/domain/player";
import { createSquadStore } from "@/infrastructure/supabase/squad-store";
import { fakeSupabase, type Reply, type RecordedCall } from "@/infrastructure/supabase/fake-client";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const KIT = "c1000000-0000-4000-8000-000000000001";
const ARCHIVED_KIT = "c3000000-0000-4000-8000-000000000003";
const OK: Reply = { data: null, error: null };

const stepNames = (call: RecordedCall | undefined) => call?.steps.map(([name]) => name);

function store(respond: (call: RecordedCall) => Reply = () => OK) {
  const fake = fakeSupabase(respond);
  return { squad: createSquadStore(fake.client), calls: fake.calls };
}

describe("kits", () => {
  it("inserts a kit with the caller's id under the team", async () => {
    const { squad, calls } = store();

    expect(await squad.addKit(TEAM, { id: KIT, name: "Home" })).toEqual({ ok: true, value: undefined });

    expect(calls[0]?.root).toEqual(["from", "kits"]);
    expect(calls[0]?.steps).toContainEqual(["insert", { id: KIT, team_id: TEAM, name: "Home" }]);
  });

  it.each([
    ["addKit", (squad: ReturnType<typeof store>["squad"]) => squad.addKit(TEAM, { id: KIT, name: "Home" })],
    ["renameKit", (squad: ReturnType<typeof store>["squad"]) => squad.renameKit(TEAM, KIT, "Home")],
    ["restoreKit", (squad: ReturnType<typeof store>["squad"]) => squad.restoreKit(TEAM, KIT)],
  ])("maps a unique violation (23505) on %s to duplicate", async (_name, run) => {
    const { squad } = store(() => ({ data: null, error: { code: "23505" } }));

    expect(await run(squad)).toEqual({ ok: false, error: "duplicate" });
  });

  it("throws on any other kit write error", async () => {
    const { squad } = store(() => ({ data: null, error: { code: "42501" } }));

    await expect(squad.addKit(TEAM, { id: KIT, name: "Home" })).rejects.toThrow("Could not save the kit");
    await expect(squad.renameKit(TEAM, KIT, "Home")).rejects.toThrow("Could not save the kit");
  });

  it("renames and restores through column updates scoped by id and team", async () => {
    const { squad, calls } = store();

    await squad.renameKit(TEAM, KIT, "Primary");
    await squad.restoreKit(TEAM, KIT);

    expect(calls[0]?.steps).toEqual([["update", { name: "Primary" }], ["eq", "id", KIT], ["eq", "team_id", TEAM]]);
    expect(calls[1]?.steps).toEqual([["update", { archived_at: null }], ["eq", "id", KIT], ["eq", "team_id", TEAM]]);
  });

  it("archives through the archive_kit RPC and throws when it refuses", async () => {
    const ok = store();
    await ok.squad.archiveKit(TEAM, KIT);
    expect(ok.calls[0]?.root).toEqual(["rpc", "archive_kit", { p_team_id: TEAM, p_kit_id: KIT }]);

    const refused = store(() => ({ data: null, error: { code: "23514" } }));
    await expect(refused.squad.archiveKit(TEAM, KIT)).rejects.toThrow("Could not archive the kit");
  });
});

const lucia = {
  id: "d1000000-0000-4000-8000-000000000001",
  name: "Lucía",
  position: "MID",
  archived_at: null,
  player_kit_numbers: [
    { kit_id: KIT, number: 7 },
    { kit_id: ARCHIVED_KIT, number: 9 },
  ],
};
const marta = { id: "d2000000-0000-4000-8000-000000000002", name: "Marta", position: null, archived_at: null, player_kit_numbers: [] };

function reads(players: unknown, kitsError: unknown = null, playersError: unknown = null) {
  return store((call) =>
    call.root[1] === "kits"
      ? { data: [{ id: KIT }], error: kitsError }
      : { data: players, error: playersError },
  );
}

describe("listPlayers", () => {
  it("maps rows to players, keeping only the numbers of active kits and dropping a null position", async () => {
    const { squad, calls } = reads([lucia, marta]);

    const players = await squad.listPlayers(TEAM, { archived: false });

    expect(players).toEqual([
      { id: lucia.id, teamId: TEAM, name: "Lucía", position: "MID", shirtNumbers: { [KIT]: 7 } },
      { id: marta.id, teamId: TEAM, name: "Marta", shirtNumbers: {} },
    ]);
    const query = calls.find((call) => call.root[1] === "players");
    expect(query?.steps).toContainEqual(["eq", "team_id", TEAM]);
    expect(query?.steps).toContainEqual(["is", "archived_at", null]);
    expect(query?.steps).toContainEqual(["order", "sort_order", { ascending: true }]);
  });

  it("asks for archived players with a not-null filter", async () => {
    const { squad, calls } = reads([]);

    await squad.listPlayers(TEAM, { archived: true });

    expect(calls.find((call) => call.root[1] === "players")?.steps).toContainEqual(["not", "archived_at", "is", null]);
  });

  it("throws on read errors and malformed rows", async () => {
    await expect(reads([], { code: "x" }).squad.listPlayers(TEAM, { archived: false })).rejects.toThrow("Could not load the squad");
    await expect(reads(null, null, { code: "x" }).squad.listPlayers(TEAM, { archived: false })).rejects.toThrow("Could not load the squad");
    await expect(reads([{ id: 1 }]).squad.listPlayers(TEAM, { archived: false })).rejects.toThrow("Malformed player row");
  });
});

describe("findPlayer", () => {
  it("resolves one player of the team by id, archived or not", async () => {
    const { squad, calls } = reads({ ...lucia, archived_at: "2026-12-01T10:00:00Z" });

    expect((await squad.findPlayer(TEAM, lucia.id))?.name).toBe("Lucía");

    const query = calls.find((call) => call.root[1] === "players");
    expect(query?.steps).toContainEqual(["eq", "id", lucia.id]);
    expect(query?.steps).toContainEqual(["eq", "team_id", TEAM]);
    expect(stepNames(query)).not.toContain("is");
  });

  it("answers null when there is no such player", async () => {
    expect(await reads(null).squad.findPlayer(TEAM, lucia.id)).toBeNull();
  });
});

describe("writes", () => {
  const player: Player = { id: lucia.id, teamId: TEAM, name: "Lucía", position: "MID", shirtNumbers: { [KIT]: 7 } };

  it("saves through the save_player RPC with the numbers keyed by kit", async () => {
    const { squad, calls } = store();

    await squad.savePlayer(TEAM, player);
    await squad.savePlayer(TEAM, { ...player, position: undefined, shirtNumbers: {} });

    expect(calls[0]?.root).toEqual([
      "rpc",
      "save_player",
      { p_team_id: TEAM, p_id: lucia.id, p_name: "Lucía", p_position: "MID", p_numbers: { [KIT]: 7 } },
    ]);
    expect(calls[1]?.root[2]).toMatchObject({ p_position: null, p_numbers: {} });
  });

  it("throws when the RPC refuses", async () => {
    const { squad } = store(() => ({ data: null, error: { code: "22023" } }));

    await expect(squad.savePlayer(TEAM, player)).rejects.toThrow("Could not save the player");
  });

  it("archives with a database-evaluated timestamp and restores by clearing it", async () => {
    const { squad, calls } = store();

    await squad.archivePlayer(TEAM, lucia.id);
    await squad.restorePlayer(TEAM, lucia.id);

    expect(calls[0]?.steps).toEqual([["update", { archived_at: "now" }], ["eq", "id", lucia.id], ["eq", "team_id", TEAM]]);
    expect(calls[1]?.steps).toEqual([["update", { archived_at: null }], ["eq", "id", lucia.id], ["eq", "team_id", TEAM]]);
  });

  it("throws when archiving or restoring fails", async () => {
    const { squad } = store(() => ({ data: null, error: { code: "42501" } }));

    await expect(squad.archivePlayer(TEAM, lucia.id)).rejects.toThrow("Could not update the player");
    await expect(squad.restorePlayer(TEAM, lucia.id)).rejects.toThrow("Could not update the player");
  });

  it("reorders through the reorder_players RPC", async () => {
    const { squad, calls } = store();

    await squad.reorder(TEAM, [marta.id, lucia.id]);

    expect(calls[0]?.root).toEqual(["rpc", "reorder_players", { p_team_id: TEAM, p_ids: [marta.id, lucia.id] }]);
    await expect(store(() => ({ data: null, error: { code: "P0002" } })).squad.reorder(TEAM, [])).rejects.toThrow("Could not reorder the squad");
  });
});
