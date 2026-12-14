import { describe, expect, it } from "vitest";
import { deepFreeze } from "@/domain/shared/deep-freeze";
import type { FieldError } from "@/domain/shared/field-error";
import type { Result } from "@/domain/shared/result";
import { createTeam, getFormatPreset, type Team } from "@/domain/team";
import {
  clearShirtNumber,
  createPlayer,
  renamePlayer,
  setPosition,
  setShirtNumber,
  type Player,
} from "./player";

function valueOf<T>(result: Result<T, FieldError[]>): T {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.value;
}

function errorsOf<T>(result: Result<T, FieldError[]>): readonly FieldError[] {
  if (result.ok) throw new Error("expected failure");
  return result.error;
}

function teamOf(id = "t1", kitIds: readonly string[] = ["home", "away"]): Team {
  return valueOf(
    createTeam({
      id,
      name: "A",
      format: getFormatPreset("F7"),
      kits: kitIds.map((kitId) => ({ id: kitId, name: `Kit ${kitId}` })),
    }),
  );
}

const team = teamOf();

function playerOf(shirtNumbers?: Readonly<Record<string, number>>, name = "Lucía"): Player {
  return valueOf(createPlayer(team, { id: "p1", name, shirtNumbers }));
}

describe("createPlayer", () => {
  it("creates a player without numbers, with the trimmed name and the team id", () => {
    expect(valueOf(createPlayer(team, { id: " p1 ", name: " Lucía " }))).toEqual({
      id: "p1",
      teamId: "t1",
      name: "Lucía",
      shirtNumbers: {},
    });
  });

  it("exposes exactly id, teamId, name and shirtNumbers", () => {
    expect(Object.keys(playerOf({ home: 7 })).sort()).toEqual(["id", "name", "shirtNumbers", "teamId"]);
  });

  it("takes the team id from the given team, not from the input", () => {
    const other = teamOf("t2");
    expect(valueOf(createPlayer(other, { id: "p1", name: "A" })).teamId).toBe("t2");
  });

  it.each([
    ["   ", { field: "name", code: "required" }],
    ["", { field: "name", code: "required" }],
    [5, { field: "name", code: "required" }],
    ["a".repeat(61), { field: "name", code: "out-of-range", min: 1, max: 60 }],
  ])("rejects name %j", (name, expected) => {
    const input = { id: "p1", name } as unknown as Parameters<typeof createPlayer>[1];
    expect(errorsOf(createPlayer(team, input))).toEqual([expected]);
  });

  it("accepts a 60 character name", () => {
    expect(playerOf(undefined, "a".repeat(60)).name).toBe("a".repeat(60));
  });

  it.each(["", "  "])("rejects id %j as required", (id) => {
    expect(errorsOf(createPlayer(team, { id, name: "A" }))).toEqual([{ field: "id", code: "required" }]);
  });

  it("stores numbers per kit, allowing different numbers for the same player", () => {
    expect(playerOf({ home: 7, away: 10 }).shirtNumbers).toEqual({ home: 7, away: 10 });
  });

  it("allows two players to share a number and one player to repeat it across kits", () => {
    const first = valueOf(createPlayer(team, { id: "p1", name: "A", shirtNumbers: { home: 9, away: 9 } }));
    const second = valueOf(createPlayer(team, { id: "p2", name: "B", shirtNumbers: { home: 9 } }));
    expect(first.shirtNumbers).toEqual({ home: 9, away: 9 });
    expect(second.shirtNumbers).toEqual({ home: 9 });
  });

  it("rejects a number for an unknown kit with the kit id", () => {
    expect(errorsOf(createPlayer(team, { id: "p1", name: "A", shirtNumbers: { ghost: 7 } }))).toEqual([
      { field: "kitId", code: "unknown-kit", kitId: "ghost" },
    ]);
  });

  it("carries the kit id on an invalid per-kit number", () => {
    expect(errorsOf(createPlayer(team, { id: "p1", name: "A", shirtNumbers: { home: 7, away: 100 } }))).toEqual([
      { field: "shirtNumber", code: "out-of-range", min: 1, max: 99, kitId: "away" },
    ]);
    expect(errorsOf(createPlayer(team, { id: "p1", name: "A", shirtNumbers: { home: 2.5 } }))).toEqual([
      { field: "shirtNumber", code: "not-integer", kitId: "home" },
    ]);
  });

  it("aggregates an empty name, an empty id and number 0 in order id, name, number", () => {
    expect(errorsOf(createPlayer(team, { id: "", name: " ", shirtNumbers: { home: 0 } }))).toEqual([
      { field: "id", code: "required" },
      { field: "name", code: "required" },
      { field: "shirtNumber", code: "out-of-range", min: 1, max: 99, kitId: "home" },
    ]);
  });

  it("is deterministic and leaves frozen inputs untouched", () => {
    const frozenTeam = deepFreeze(teamOf());
    const input = deepFreeze({ id: "p1", name: " A ", shirtNumbers: { home: 7 } });
    expect(createPlayer(frozenTeam, input)).toEqual(createPlayer(frozenTeam, input));
    expect(input).toEqual({ id: "p1", name: " A ", shirtNumbers: { home: 7 } });
  });

  it("does not alias the input numbers", () => {
    const shirtNumbers = { home: 7 };
    const created = valueOf(createPlayer(team, { id: "p1", name: "A", shirtNumbers }));
    expect(created.shirtNumbers).not.toBe(shirtNumbers);
  });

  it("treats a __proto__ key as an unknown kit and a __proto__ kit id as a normal own key", () => {
    const hostile = JSON.parse('{"__proto__": 5}') as Record<string, number>;
    expect(errorsOf(createPlayer(team, { id: "p1", name: "A", shirtNumbers: hostile }))).toEqual([
      { field: "kitId", code: "unknown-kit", kitId: "__proto__" },
    ]);
    const protoTeam = teamOf("t1", ["__proto__"]);
    const created = valueOf(createPlayer(protoTeam, { id: "p1", name: "A", shirtNumbers: hostile }));
    expect(Object.hasOwn(created.shirtNumbers, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(created.shirtNumbers)).toBe(Object.prototype);
  });
});

describe("renamePlayer", () => {
  const player = playerOf({ home: 7 });

  it("trims the name and keeps id, team and numbers; the original is unchanged", () => {
    const renamed = valueOf(renamePlayer(player, " Lucia M "));
    expect(renamed).toEqual({ id: "p1", teamId: "t1", name: "Lucia M", shirtNumbers: { home: 7 } });
    expect(player.name).toBe("Lucía");
  });

  it.each([
    ["", { field: "name", code: "required" }],
    ["a".repeat(61), { field: "name", code: "out-of-range", min: 1, max: 60 }],
  ])("rejects name %j and leaves the player unchanged", (name, expected) => {
    expect(errorsOf(renamePlayer(player, name))).toEqual([expected]);
    expect(player.name).toBe("Lucía");
  });
});

describe("setShirtNumber", () => {
  const player = playerOf({ home: 7 });

  it("sets a number for another kit and keeps the rest; the original is unchanged", () => {
    const updated = valueOf(setShirtNumber(player, team, "away", 10));
    expect(updated.shirtNumbers).toEqual({ home: 7, away: 10 });
    expect(player.shirtNumbers).toEqual({ home: 7 });
  });

  it("overwrites the number of an existing kit", () => {
    expect(valueOf(setShirtNumber(player, team, "home", 8)).shirtNumbers).toEqual({ home: 8 });
  });

  it.each([1, 99])("accepts the boundary %j", (n) => {
    expect(valueOf(setShirtNumber(player, team, "home", n)).shirtNumbers.home).toBe(n);
  });

  it.each([0, 100])("rejects %j as out-of-range with the kit id", (n) => {
    expect(errorsOf(setShirtNumber(player, team, "home", n))).toEqual([
      { field: "shirtNumber", code: "out-of-range", min: 1, max: 99, kitId: "home" },
    ]);
  });

  it.each([7.5, NaN, "7"])("rejects %j as not-integer", (n) => {
    expect(errorsOf(setShirtNumber(player, team, "home", n as number))).toEqual([
      { field: "shirtNumber", code: "not-integer", kitId: "home" },
    ]);
  });

  it("rejects an unknown kit and leaves the player unchanged", () => {
    expect(errorsOf(setShirtNumber(player, team, "ghost", 5))).toEqual([
      { field: "kitId", code: "unknown-kit", kitId: "ghost" },
    ]);
    expect(player.shirtNumbers).toEqual({ home: 7 });
  });

  it("rejects a player of another team as a teamId mismatch", () => {
    expect(errorsOf(setShirtNumber(player, teamOf("t2"), "home", 5))).toEqual([
      { field: "teamId", code: "mismatch" },
    ]);
  });
});

describe("clearShirtNumber", () => {
  const player = playerOf({ home: 7, away: 10 });

  it("removes the key for that kit and keeps the others; the original is unchanged", () => {
    const cleared = valueOf(clearShirtNumber(player, team, "home"));
    expect(cleared.shirtNumbers).toEqual({ away: 10 });
    expect(Object.hasOwn(cleared.shirtNumbers, "home")).toBe(false);
    expect(player.shirtNumbers).toEqual({ home: 7, away: 10 });
  });

  it("is ok and equal when the kit had no number", () => {
    const only = playerOf({ home: 7 });
    expect(valueOf(clearShirtNumber(only, team, "away"))).toEqual(only);
  });

  it("rejects an unknown kit", () => {
    expect(errorsOf(clearShirtNumber(player, team, "ghost"))).toEqual([
      { field: "kitId", code: "unknown-kit", kitId: "ghost" },
    ]);
  });

  it("rejects a player of another team as a teamId mismatch", () => {
    expect(errorsOf(clearShirtNumber(player, teamOf("t2"), "home"))).toEqual([
      { field: "teamId", code: "mismatch" },
    ]);
  });
});

describe("position", () => {
  it("creates a player without a position: the key is absent", () => {
    expect("position" in playerOf({ home: 7 })).toBe(false);
  });

  it.each(["GK", "DEF", "MID", "FWD"] as const)("creates a player with position %s", (position) => {
    expect(valueOf(createPlayer(team, { id: "p1", name: "Lucía", position })).position).toBe(position);
  });

  it("rejects an invalid position as an error on the position field", () => {
    expect(errorsOf(createPlayer(team, { id: "p1", name: "Lucía", position: "ST" as never }))).toEqual([
      { field: "position", code: "out-of-range" },
    ]);
  });

  it("aggregates a position error with the other errors", () => {
    expect(errorsOf(createPlayer(team, { id: "p1", name: " ", position: "ST" as never })).map((e) => e.field)).toEqual([
      "name",
      "position",
    ]);
  });

  it("sets and clears the position without touching the original or the other fields", () => {
    const original = playerOf({ home: 7 });
    const set = valueOf(setPosition(original, "MID"));
    expect(set).toEqual({ ...original, position: "MID" });
    expect("position" in original).toBe(false);
    const cleared = valueOf(setPosition(set, undefined));
    expect(cleared).toEqual(original);
    expect("position" in cleared).toBe(false);
  });

  it("rejects an invalid position on setPosition and keeps the player unchanged", () => {
    const original = playerOf();
    expect(errorsOf(setPosition(original, "ST" as never))).toEqual([{ field: "position", code: "out-of-range" }]);
    expect(original).toEqual(playerOf());
  });

  it("keeps the position when renaming and setting numbers", () => {
    const withPosition = valueOf(setPosition(playerOf(), "GK"));
    expect(valueOf(renamePlayer(withPosition, "Ana")).position).toBe("GK");
    expect(valueOf(setShirtNumber(withPosition, team, "home", 3)).position).toBe("GK");
  });
});
