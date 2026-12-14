import { describe, expect, it } from "vitest";
import { deepFreeze } from "@/domain/shared/deep-freeze";
import type { Player } from "./player";
import type { Position } from "./position";
import { moveInOrder, numberClashes, SORT_MODES, sortSquad } from "./squad-order";

function player(id: string, position?: Position, numbers: Record<string, number> = {}): Player {
  return { id, teamId: "t1", name: id, shirtNumbers: numbers, ...(position && { position }) };
}

const ids = (players: readonly Player[]) => players.map((p) => p.id);

describe("SORT_MODES", () => {
  it("lists the four modes, manual first", () => {
    expect(SORT_MODES).toEqual(["manual", "position", "position-desc", "number"]);
  });
});

describe("sortSquad", () => {
  const squad = [player("mid", "MID"), player("none"), player("fwd", "FWD"), player("gk", "GK"), player("def", "DEF")];

  it("keeps the given (stored) order in manual mode and returns a new array", () => {
    const sorted = sortSquad(squad, "manual");
    expect(ids(sorted)).toEqual(ids(squad));
    expect(sorted).not.toBe(squad);
  });

  it("sorts by position ascending with players without a position last (S-SMU-2)", () => {
    expect(ids(sortSquad(squad, "position"))).toEqual(["gk", "def", "mid", "fwd", "none"]);
  });

  it("sorts by position descending, still with players without a position last", () => {
    expect(ids(sortSquad(squad, "position-desc"))).toEqual(["fwd", "mid", "def", "gk", "none"]);
  });

  it("keeps the stored order among players of the same position", () => {
    const same = [player("b", "MID"), player("a", "MID"), player("c", "GK")];
    expect(ids(sortSquad(same, "position"))).toEqual(["c", "b", "a"]);
    expect(ids(sortSquad(same, "position-desc"))).toEqual(["b", "a", "c"]);
  });

  it("sorts by the shirt number of the selected kit, unnumbered last (S-SMU-3)", () => {
    const numbered = [player("ten", undefined, { home: 10 }), player("none"), player("three", undefined, { home: 3 }), player("other", undefined, { away: 1 })];
    expect(ids(sortSquad(numbered, "number", "home"))).toEqual(["three", "ten", "none", "other"]);
  });

  it("falls back to the stored order in number mode without a kit", () => {
    expect(ids(sortSquad(squad, "number"))).toEqual(ids(squad));
  });

  it("does not mutate a frozen input", () => {
    const frozen = deepFreeze([...squad]);
    expect(() => sortSquad(frozen, "position")).not.toThrow();
  });
});

describe("moveInOrder", () => {
  it("moves an id up or down by one place (S-SMU-4)", () => {
    expect(moveInOrder(["a", "b", "c"], "c", "up")).toEqual(["a", "c", "b"]);
    expect(moveInOrder(["a", "b", "c"], "a", "down")).toEqual(["b", "a", "c"]);
  });

  it("is a no-op at the edges and for unknown ids, and returns a new array", () => {
    const order = ["a", "b"];
    expect(moveInOrder(order, "a", "up")).toEqual(["a", "b"]);
    expect(moveInOrder(order, "b", "down")).toEqual(["a", "b"]);
    expect(moveInOrder(order, "x", "up")).toEqual(["a", "b"]);
    expect(moveInOrder(order, "a", "up")).not.toBe(order);
  });
});

describe("numberClashes", () => {
  const squad = [player("a", undefined, { home: 9 }), player("b", undefined, { home: 9, away: 1 }), player("c", undefined, { away: 9 })];

  it("returns the other players that wear the same number in the same kit (S-SMU-6)", () => {
    expect(ids(numberClashes(squad, "home", 9))).toEqual(["a", "b"]);
  });

  it("ignores the player being saved and other kits", () => {
    expect(ids(numberClashes(squad, "home", 9, "a"))).toEqual(["b"]);
    expect(numberClashes(squad, "away", 5)).toEqual([]);
  });
});
