import { describe, expect, it } from "vitest";
import * as team from "@/domain/team";

describe("team public entry", () => {
  it.each([
    "createTeam",
    "renameTeam",
    "changeTeamFormat",
    "validateMatchFormat",
    "getFormatPreset",
    "resolveMatchFormat",
    "validateKits",
    "addKit",
    "renameKit",
    "archiveKit",
  ])("exports the function %s", (name) => {
    expect(typeof (team as Record<string, unknown>)[name]).toBe("function");
  });

  it("exports the preset ids and bounds with their documented values", () => {
    expect(team.FORMAT_PRESET_IDS).toEqual(["F7", "F8", "F11"]);
    expect(team.FORMAT_PRESETS.F8.playersOnField).toBe(8);
    expect(team.FORMAT_BOUNDS.periodMinutes).toEqual({ min: 1, max: 60 });
    expect(team.PLAYERS_ON_FIELD_OPTIONS).toEqual([7, 8, 11]);
  });

  it("works end to end through the entry point", () => {
    const created = team.createTeam({ id: "t1", name: "Benjamín A", format: team.getFormatPreset("F7"), kits: [{ id: "home", name: "Home" }] });
    if (!created.ok) throw new Error("expected ok");
    const snapshot = team.resolveMatchFormat(created.value.format, { periodMinutes: 25 });
    expect(snapshot).toEqual({ ok: true, value: { ...team.FORMAT_PRESETS.F7, periodMinutes: 25 } });
  });
});
