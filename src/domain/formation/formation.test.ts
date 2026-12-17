import { describe, expect, it } from "vitest";
import { validateFormation } from "./formation";

const valid = () => ({
  id: "f7-3-2-1",
  name: "3-2-1",
  playersOnField: 7,
  slots: [
    { id: "gk", role: "GK", x: 0.5, y: 0.92 },
    { id: "def-1", role: "DEF", x: 0.25, y: 0.74 },
    { id: "def-2", role: "DEF", x: 0.5, y: 0.74 },
    { id: "def-3", role: "DEF", x: 0.75, y: 0.74 },
    { id: "mid-1", role: "MID", x: 0.333, y: 0.52 },
    { id: "mid-2", role: "MID", x: 0.667, y: 0.52 },
    { id: "fwd-1", role: "FWD", x: 0.5, y: 0.3 },
  ],
});

const at = (input: ReturnType<typeof valid>, index: number) => {
  const slot = input.slots[index];
  if (!slot) throw new Error(`no slot ${index}`);
  return slot;
};

describe("validateFormation", () => {
  it("accepts a valid formation and returns a rebuilt copy", () => {
    const input = { ...valid(), extra: "dropped", id: "  f7-3-2-1  " };
    const result = validateFormation(input, 7);
    expect(result).toEqual({ ok: true, value: valid() });
    if (result.ok) expect(result.value).not.toBe(input);
  });

  it.each([null, undefined, 3, "x", []])("rejects a non-object %s with slots required", (value) => {
    expect(validateFormation(value, 7)).toEqual({ ok: false, error: [{ field: "slots", code: "required" }] });
  });

  it("rejects slots that are not an array", () => {
    expect(validateFormation({ ...valid(), slots: "nope" }, 7)).toEqual({
      ok: false,
      error: [{ field: "slots", code: "required" }],
    });
  });

  it("rejects an empty id and an empty name", () => {
    const result = validateFormation({ ...valid(), id: " ", name: "" }, 7);
    expect(result).toEqual({
      ok: false,
      error: [
        { field: "id", code: "required" },
        { field: "name", code: "required" },
      ],
    });
  });

  it("rejects a playersOnField that differs from the expected count", () => {
    const result = validateFormation({ ...valid(), playersOnField: 8 }, 7);
    expect(result).toEqual({ ok: false, error: [{ field: "playersOnField", code: "mismatch" }] });
  });

  it("rejects a wrong slot count", () => {
    const input = valid();
    input.slots.pop();
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [{ field: "slots", code: "out-of-range", min: 7, max: 7 }],
    });
  });

  it("rejects an empty slot id with its index", () => {
    const input = valid();
    at(input, 2).id = " ";
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [{ field: "slots.id", code: "required", index: 2 }],
    });
  });

  it("rejects a duplicate slot id on the later occurrence", () => {
    const input = valid();
    at(input, 3).id = "def-1";
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [{ field: "slots.id", code: "duplicate", index: 3 }],
    });
  });

  it("rejects an unknown role", () => {
    const input = valid();
    at(input, 4).role = "STRIKER";
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [{ field: "slots.role", code: "out-of-range", index: 4 }],
    });
  });

  it("requires exactly one goalkeeper: none", () => {
    const input = valid();
    at(input, 0).role = "DEF";
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [{ field: "slots.role", code: "required" }],
    });
  });

  it("requires exactly one goalkeeper: a second one is a duplicate on the 2nd", () => {
    const input = valid();
    at(input, 1).role = "GK";
    at(input, 2).role = "GK";
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [
        { field: "slots.role", code: "duplicate", index: 1 },
        { field: "slots.role", code: "duplicate", index: 2 },
      ],
    });
  });

  it.each([NaN, Infinity, -Infinity, -0.1, 1.2, "0.5", null])("rejects x = %s", (x) => {
    const input = valid();
    (at(input, 1) as { x: unknown }).x = x;
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [{ field: "slots.x", code: "out-of-range", min: 0, max: 1, index: 1 }],
    });
  });

  it.each([NaN, Infinity, -Infinity, -0.1, 1.2])("rejects y = %s", (y) => {
    const input = valid();
    at(input, 5).y = y;
    expect(validateFormation(input, 7)).toEqual({
      ok: false,
      error: [{ field: "slots.y", code: "out-of-range", min: 0, max: 1, index: 5 }],
    });
  });

  it("accepts the boundary coordinates 0 and 1", () => {
    const input = valid();
    at(input, 1).x = 0;
    at(input, 1).y = 1;
    at(input, 2).x = 1;
    at(input, 2).y = 0;
    expect(validateFormation(input, 7).ok).toBe(true);
  });

  it("collects every violation at once", () => {
    const input = valid();
    at(input, 1).x = 2;
    at(input, 2).role = "STRIKER";
    at(input, 3).id = "def-1";
    const result = validateFormation({ ...input, playersOnField: 9 }, 7);
    expect(result).toEqual({
      ok: false,
      error: [
        { field: "playersOnField", code: "mismatch" },
        { field: "slots.x", code: "out-of-range", min: 0, max: 1, index: 1 },
        { field: "slots.role", code: "out-of-range", index: 2 },
        { field: "slots.id", code: "duplicate", index: 3 },
      ],
    });
  });

  it("does not mutate its input", () => {
    const input = valid();
    const copy = structuredClone(input);
    validateFormation(input, 7);
    expect(input).toEqual(copy);
  });
});
