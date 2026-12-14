import { describe, expect, it } from "vitest";
import type { FieldError } from "./field-error";
import { NAME_MAX_LENGTH, trimmedOrNull, validateId, validateName } from "./text-fields";

describe("trimmedOrNull", () => {
  it.each([
    ["  a b ", "a b"],
    ["x", "x"],
  ])("trims %j to %j", (input, expected) => {
    expect(trimmedOrNull(input)).toBe(expected);
  });

  it.each(["", "   ", 5, null, undefined, {}])("returns null for %j", (input) => {
    expect(trimmedOrNull(input)).toBeNull();
  });
});

describe("validateId", () => {
  it("returns the trimmed id and records no error", () => {
    const errors: FieldError[] = [];
    expect(validateId("id", " p1 ", errors)).toBe("p1");
    expect(errors).toEqual([]);
  });

  it.each(["", "  ", 5, undefined])("records required on the given field for %j", (value) => {
    const errors: FieldError[] = [];
    expect(validateId("teamId", value, errors)).toBeUndefined();
    expect(errors).toEqual([{ field: "teamId", code: "required" }]);
  });
});

describe("validateName", () => {
  it("exposes the name limit as 60", () => {
    expect(NAME_MAX_LENGTH).toBe(60);
  });

  it("returns the trimmed name and records no error", () => {
    const errors: FieldError[] = [];
    expect(validateName("name", "  Lucía ", errors)).toBe("Lucía");
    expect(errors).toEqual([]);
  });

  it("accepts 60 characters, including a padded name that is 60 after trim", () => {
    const name = "a".repeat(60);
    const errors: FieldError[] = [];
    expect(validateName("name", `  ${name} `, errors)).toBe(name);
    expect(errors).toEqual([]);
  });

  it.each(["", "   ", 5, null])("records required for %j", (value) => {
    const errors: FieldError[] = [];
    expect(validateName("kits.name", value, errors)).toBeUndefined();
    expect(errors).toEqual([{ field: "kits.name", code: "required" }]);
  });

  it("records out-of-range min 1 max 60 for 61 characters", () => {
    const errors: FieldError[] = [];
    expect(validateName("name", "a".repeat(61), errors)).toBeUndefined();
    expect(errors).toEqual([{ field: "name", code: "out-of-range", min: 1, max: 60 }]);
  });
});
