import { describe, expect, it } from "vitest";
import { deepFreeze } from "@/domain/shared/deep-freeze";
import type { FieldError } from "@/domain/shared/field-error";
import type { Result } from "@/domain/shared/result";
import {
  clearGuestShirtNumber,
  createGuest,
  renameGuest,
  setGuestShirtNumber,
  type GuestPlayer,
} from "./guest";

function valueOf<T>(result: Result<T, FieldError[]>): T {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.value;
}

function errorsOf<T>(result: Result<T, FieldError[]>): readonly FieldError[] {
  if (result.ok) throw new Error("expected failure");
  return result.error;
}

const guest: GuestPlayer = valueOf(createGuest({ id: "g1", name: "Pablo", matchId: "m1", shirtNumber: 5 }));

describe("createGuest", () => {
  it("creates a guest with trimmed fields, the match id and the number", () => {
    expect(valueOf(createGuest({ id: " g1 ", name: " Pablo ", matchId: " m1 ", shirtNumber: 5 }))).toEqual({
      id: "g1",
      name: "Pablo",
      matchId: "m1",
      shirtNumber: 5,
    });
  });

  it("omits the shirtNumber key when no number is given", () => {
    const created = valueOf(createGuest({ id: "g1", name: "Pablo", matchId: "m1" }));
    expect(Object.keys(created).sort()).toEqual(["id", "matchId", "name"]);
    expect(Object.hasOwn(created, "shirtNumber")).toBe(false);
  });

  it("has no team or origin fields", () => {
    expect(Object.keys(guest).sort()).toEqual(["id", "matchId", "name", "shirtNumber"]);
  });

  it.each([
    ["", { field: "matchId", code: "required" }],
    ["  ", { field: "matchId", code: "required" }],
    [undefined, { field: "matchId", code: "required" }],
  ])("rejects matchId %j", (matchId, expected) => {
    const input = { id: "g1", name: "Pablo", matchId } as unknown as Parameters<typeof createGuest>[0];
    expect(errorsOf(createGuest(input))).toEqual([expected]);
  });

  it.each([
    [0, { field: "shirtNumber", code: "out-of-range", min: 1, max: 99 }],
    [100, { field: "shirtNumber", code: "out-of-range", min: 1, max: 99 }],
    [3.5, { field: "shirtNumber", code: "not-integer" }],
  ])("rejects shirt number %j", (shirtNumber, expected) => {
    expect(errorsOf(createGuest({ id: "g1", name: "Pablo", matchId: "m1", shirtNumber }))).toEqual([expected]);
  });

  it.each([1, 99])("accepts the boundary shirt number %j", (shirtNumber) => {
    expect(valueOf(createGuest({ id: "g1", name: "P", matchId: "m1", shirtNumber })).shirtNumber).toBe(shirtNumber);
  });

  it("aggregates an empty name, an empty matchId and number 100 in order id, name, matchId, number", () => {
    expect(errorsOf(createGuest({ id: "g1", name: " ", matchId: "", shirtNumber: 100 }))).toEqual([
      { field: "name", code: "required" },
      { field: "matchId", code: "required" },
      { field: "shirtNumber", code: "out-of-range", min: 1, max: 99 },
    ]);
  });

  it("rejects an empty id and a 61 character name", () => {
    expect(errorsOf(createGuest({ id: "", name: "a".repeat(61), matchId: "m1" }))).toEqual([
      { field: "id", code: "required" },
      { field: "name", code: "out-of-range", min: 1, max: 60 },
    ]);
  });
});

describe("renameGuest", () => {
  it("trims the name, keeps the match id and number; the original is unchanged", () => {
    const renamed = valueOf(renameGuest(guest, " Pablo R "));
    expect(renamed).toEqual({ id: "g1", name: "Pablo R", matchId: "m1", shirtNumber: 5 });
    expect(guest.name).toBe("Pablo");
  });

  it("rejects an invalid name", () => {
    expect(errorsOf(renameGuest(guest, ""))).toEqual([{ field: "name", code: "required" }]);
    expect(errorsOf(renameGuest(guest, "a".repeat(61)))).toEqual([
      { field: "name", code: "out-of-range", min: 1, max: 60 },
    ]);
  });
});

describe("guest shirt number", () => {
  it("sets and overwrites the number without touching the match id; the original is unchanged", () => {
    const updated = valueOf(setGuestShirtNumber(guest, 8));
    expect(updated).toEqual({ id: "g1", name: "Pablo", matchId: "m1", shirtNumber: 8 });
    expect(guest.shirtNumber).toBe(5);
  });

  it("sets a number on a guest that had none", () => {
    const bare = valueOf(createGuest({ id: "g2", name: "Ana", matchId: "m1" }));
    expect(valueOf(setGuestShirtNumber(bare, 11)).shirtNumber).toBe(11);
  });

  it("rejects an invalid number", () => {
    expect(errorsOf(setGuestShirtNumber(guest, 0))).toEqual([
      { field: "shirtNumber", code: "out-of-range", min: 1, max: 99 },
    ]);
    expect(errorsOf(setGuestShirtNumber(guest, 2.5))).toEqual([{ field: "shirtNumber", code: "not-integer" }]);
  });

  it("clears the number by removing the key; the original is unchanged", () => {
    const cleared = clearGuestShirtNumber(guest);
    expect(cleared).toEqual({ id: "g1", name: "Pablo", matchId: "m1" });
    expect(Object.hasOwn(cleared, "shirtNumber")).toBe(false);
    expect(guest.shirtNumber).toBe(5);
  });

  it("works on frozen guests", () => {
    const frozen = deepFreeze({ ...guest });
    expect(clearGuestShirtNumber(frozen).matchId).toBe("m1");
    expect(valueOf(setGuestShirtNumber(frozen, 9)).shirtNumber).toBe(9);
  });
});

describe("matchId immutability", () => {
  it("offers no operation parameter to change the match id", () => {
    expect(renameGuest.length).toBe(2);
    expect(setGuestShirtNumber.length).toBe(2);
    expect(clearGuestShirtNumber.length).toBe(1);
  });

  it("keeps the match id through every operation", () => {
    const renamed = valueOf(renameGuest(guest, "Otro"));
    const numbered = valueOf(setGuestShirtNumber(renamed, 3));
    expect(clearGuestShirtNumber(numbered).matchId).toBe("m1");
  });
});
