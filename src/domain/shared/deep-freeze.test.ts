import { describe, expect, it } from "vitest";
import { deepFreeze } from "@/domain/shared/deep-freeze";

describe("deepFreeze", () => {
  it("freezes the value and every nested object and array", () => {
    const value = deepFreeze({ a: { b: [{ c: 1 }] }, d: 2 });
    expect(Object.isFrozen(value)).toBe(true);
    expect(Object.isFrozen(value.a)).toBe(true);
    expect(Object.isFrozen(value.a.b)).toBe(true);
    expect(Object.isFrozen(value.a.b[0])).toBe(true);
  });

  it("returns the same reference and keeps the values", () => {
    const input = { a: { b: 1 } };
    const frozen = deepFreeze(input);
    expect(frozen).toBe(input);
    expect(frozen).toEqual({ a: { b: 1 } });
  });

  it("makes nested mutation throw in strict mode", () => {
    const value = deepFreeze({ a: { b: 1 } });
    expect(() => {
      (value.a as { b: number }).b = 2;
    }).toThrow(TypeError);
  });
});
