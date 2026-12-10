import { describe, expect, it } from "vitest";
import * as player from "@/domain/player";
import { createTeam, getFormatPreset } from "@/domain/team";

describe("player public entry", () => {
  it.each([
    "createPlayer",
    "renamePlayer",
    "setShirtNumber",
    "clearShirtNumber",
    "pruneKitNumbers",
    "removeKitAndPrune",
    "validateShirtNumber",
    "createGuest",
    "renameGuest",
    "setGuestShirtNumber",
    "clearGuestShirtNumber",
  ])("exports the function %s", (name) => {
    expect(typeof (player as Record<string, unknown>)[name]).toBe("function");
  });

  it("exports the shirt number bounds with their documented values", () => {
    expect(player.SHIRT_NUMBER_BOUNDS).toEqual({ min: 1, max: 99 });
  });

  it("works end to end through the entry points", () => {
    const team = createTeam({
      id: "t1",
      name: "Benjamín A",
      format: getFormatPreset("F7"),
      kits: [{ id: "home", name: "Home" }],
    });
    if (!team.ok) throw new Error("expected ok");
    const created = player.createPlayer(team.value, { id: "p1", name: "Lucía", shirtNumbers: { home: 7 } });
    expect(created).toEqual({
      ok: true,
      value: { id: "p1", teamId: "t1", name: "Lucía", shirtNumbers: { home: 7 } },
    });
    const guest: player.GuestPlayer = { id: "g1", name: "Pablo", matchId: "m1" };
    expect(player.setGuestShirtNumber(guest, 5)).toEqual({ ok: true, value: { ...guest, shirtNumber: 5 } });
  });
});
