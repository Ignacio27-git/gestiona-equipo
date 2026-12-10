import { describe, expect, it } from "vitest";
import { POSITIONS, validatePosition } from "./position";

describe("POSITIONS", () => {
  it("lists the four positions in field order", () => {
    expect(POSITIONS).toEqual(["GK", "DEF", "MID", "FWD"]);
  });
});

describe("validatePosition", () => {
  it.each(["GK", "DEF", "MID", "FWD"])("accepts %s", (position) => {
    expect(validatePosition(position)).toEqual({ ok: true, value: position });
  });

  it.each(["ST", "gk", "", " GK", 1, null, undefined, {}])("rejects %j as out-of-range on position", (value) => {
    expect(validatePosition(value)).toEqual({ ok: false, error: { field: "position", code: "out-of-range" } });
  });
});
