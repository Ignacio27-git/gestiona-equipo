import { describe, expect, it } from "vitest";
import { fairShareSeconds, floorMinutes, orderByLeastPlayed } from "@/domain/match/minutes";

describe("floorMinutes", () => {
  it.each([
    [0, 0],
    [59, 0],
    [60, 1],
    [119.9, 1],
    [3600, 60],
  ])("floors %s seconds to %s minutes", (seconds, minutes) => {
    expect(floorMinutes(seconds)).toBe(minutes);
  });
});

describe("orderByLeastPlayed", () => {
  it("sorts ascending by seconds and keeps called-up order on ties", () => {
    const players = [
      { playerId: "A", seconds: 100 },
      { playerId: "B", seconds: 50 },
      { playerId: "C", seconds: 100 },
    ];
    expect(orderByLeastPlayed(players).map((player) => player.playerId)).toEqual(["B", "A", "C"]);
  });

  it("keeps the input order when everybody is tied", () => {
    const players = [
      { playerId: "Z", seconds: 0 },
      { playerId: "M", seconds: 0 },
      { playerId: "A", seconds: 0 },
    ];
    expect(orderByLeastPlayed(players).map((player) => player.playerId)).toEqual(["Z", "M", "A"]);
  });

  it("returns a new array and does not reorder the input", () => {
    const players = [
      { playerId: "A", seconds: 9 },
      { playerId: "B", seconds: 1 },
    ];
    const ordered = orderByLeastPlayed(players);
    expect(ordered).not.toBe(players);
    expect(players.map((player) => player.playerId)).toEqual(["A", "B"]);
  });
});

describe("fairShareSeconds", () => {
  it("shares the field time between all called-up players", () => {
    expect(fairShareSeconds(1200, 7, 10)).toBe(840);
  });

  it("floors a non-integer share", () => {
    expect(fairShareSeconds(1000, 7, 3)).toBe(2333);
  });

  it("is the whole time when everybody called up is on the field", () => {
    expect(fairShareSeconds(900, 7, 7)).toBe(900);
  });

  it("is 0 with nobody called up", () => {
    expect(fairShareSeconds(1200, 7, 0)).toBe(0);
  });
});
