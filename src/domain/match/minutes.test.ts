import { describe, expect, it } from "vitest";
import { fairShareSeconds, floorMinutes, isOwed, orderByLeastPlayed, OWED_RULE } from "@/domain/match/minutes";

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

describe("OWED_RULE", () => {
  it("keeps the provisional thresholds in one named constant set (D.1/D-33)", () => {
    expect(OWED_RULE).toEqual({ floorMinutes: 2, ratio: 0.4 });
  });
});

describe("isOwed", () => {
  const min = (minutes: number, seconds = 0) => minutes * 60 + seconds;

  it.each([
    // fair 20': threshold max(2, round(8)) = 8, so owed at 12' or less
    [min(12), min(20), true],
    [min(13), min(20), false],
    [min(0), min(20), true],
    // fair 4': threshold max(2, round(1.6) = 2) = 2, so owed at 2' or less
    [min(2), min(4), true],
    [min(3), min(4), false],
    // fair 10': threshold max(2, 4) = 4; 7:30 is 7 whole minutes, deficit 3
    [min(7, 30), min(10), false],
    [min(6, 59), min(10), true],
    [min(6), min(10), true],
  ])("played %s s with fair share %s s is owed: %s", (played, fair, owed) => {
    expect(isOwed(played, fair)).toBe(owed);
  });

  it("is never owed when nobody has a fair share yet", () => {
    expect(isOwed(0, 0)).toBe(false);
  });

  it("is not owed when the player played more than the fair share", () => {
    expect(isOwed(min(15), min(10))).toBe(false);
  });

  it("rounds the fair share to whole minutes like the prototype", () => {
    // fair 150 s -> round(2.5) = 3 min; threshold max(2, round(1.2) = 1) = 2; played 0 -> deficit 3 -> owed
    expect(isOwed(0, 150)).toBe(true);
    // played 60 s -> deficit 2 -> owed; played 120 s -> deficit 1 -> not owed
    expect(isOwed(60, 150)).toBe(true);
    expect(isOwed(120, 150)).toBe(false);
  });
});
