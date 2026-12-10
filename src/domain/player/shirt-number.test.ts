import { describe, expect, it } from "vitest";
import { SHIRT_NUMBER_BOUNDS, validateShirtNumber } from "./shirt-number";

describe("SHIRT_NUMBER_BOUNDS", () => {
  it("is 1 to 99", () => {
    expect(SHIRT_NUMBER_BOUNDS).toEqual({ min: 1, max: 99 });
  });
});

describe("validateShirtNumber", () => {
  it.each([1, 7, 10, 99])("accepts %j", (value) => {
    expect(validateShirtNumber(value)).toEqual({ ok: true, value });
  });

  it.each([0, 100, -1, 1000])("rejects %j as out-of-range min 1 max 99", (value) => {
    expect(validateShirtNumber(value)).toEqual({
      ok: false,
      error: { field: "shirtNumber", code: "out-of-range", min: 1, max: 99 },
    });
  });

  it.each([7.5, NaN, Infinity, -Infinity, "7", null, undefined, true])("rejects %j as not-integer", (value) => {
    expect(validateShirtNumber(value)).toEqual({
      ok: false,
      error: { field: "shirtNumber", code: "not-integer" },
    });
  });
});
