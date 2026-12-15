import { describe, expect, it } from "vitest";
import { getFormatPreset } from "./presets";
import { resolveMatchFormat } from "./resolve-match-format";
import type { MatchFormat } from "./match-format";

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

const f7 = getFormatPreset("F7");
const limited3: MatchFormat = {
  ...f7,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 3 } },
};

function valueOf(result: ReturnType<typeof resolveMatchFormat>) {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.value;
}

describe("resolveMatchFormat", () => {
  it("without override returns F7 values as a distinct frozen object", () => {
    const resolved = valueOf(resolveMatchFormat(f7));
    expect(resolved).toEqual(f7);
    expect(resolved).not.toBe(f7);
    expect(resolved.substitutions).not.toBe(f7.substitutions);
    expect(Object.isFrozen(resolved)).toBe(true);
    expect(Object.isFrozen(resolved.substitutions)).toBe(true);
    expect(Object.isFrozen(resolved.substitutions.maxSubstitutions)).toBe(true);
  });

  it("an empty override behaves like no override", () => {
    expect(valueOf(resolveMatchFormat(f7, {}))).toEqual(f7);
  });

  it("a partial override of periodMinutes 25 keeps the rest of the team format", () => {
    expect(valueOf(resolveMatchFormat(f7, { periodMinutes: 25 }))).toEqual({ ...f7, periodMinutes: 25 });
  });

  it("an override of reentry only keeps the team limit", () => {
    const resolved = valueOf(resolveMatchFormat(limited3, { substitutions: { reentry: false } }));
    expect(resolved.substitutions).toEqual({ reentry: false, maxSubstitutions: { kind: "limited", max: 3 } });
  });

  it("an override limit replaces the team limit whole", () => {
    const resolved = valueOf(
      resolveMatchFormat(f7, { substitutions: { maxSubstitutions: { kind: "limited", max: 3 } } }),
    );
    expect(resolved.substitutions).toEqual({ reentry: true, maxSubstitutions: { kind: "limited", max: 3 } });
  });

  it("an explicit unset override wins over a limited team limit", () => {
    const resolved = valueOf(
      resolveMatchFormat(limited3, { substitutions: { maxSubstitutions: { kind: "unset" } } }),
    );
    expect(resolved.substitutions.maxSubstitutions).toEqual({ kind: "unset" });
  });

  it("reports an invalid override field and leaves the team format untouched", () => {
    const result = resolveMatchFormat(f7, { playersOnField: 12 });
    expect(result).toEqual({
      ok: false,
      error: [{ field: "playersOnField", code: "not-allowed", allowed: [7, 8, 11] }],
    });
    expect(f7.playersOnField).toBe(7);
  });

  it("also reports an invalid base format", () => {
    const badBase = { ...f7, periods: 0 } as MatchFormat;
    expect(resolveMatchFormat(badBase)).toEqual({
      ok: false,
      error: [{ field: "periods", code: "out-of-range", min: 1, max: 4 }],
    });
  });

  it("treats explicit undefined override fields as absent", () => {
    const resolved = valueOf(
      resolveMatchFormat(f7, {
        periods: undefined,
        substitutions: { reentry: undefined, maxSubstitutions: undefined },
      }),
    );
    expect(resolved).toEqual(f7);
  });

  it("resolves deep-frozen inputs without throwing or changing them", () => {
    const frozenBase = deepFreeze(structuredClone(limited3));
    const frozenOverride = deepFreeze({
      periodMinutes: 20,
      substitutions: { reentry: false },
    });
    const resolved = valueOf(resolveMatchFormat(frozenBase, frozenOverride));
    expect(resolved).toEqual({
      ...limited3,
      periodMinutes: 20,
      substitutions: { reentry: false, maxSubstitutions: { kind: "limited", max: 3 } },
    });
    expect(frozenBase).toEqual(limited3);
    expect(frozenOverride).toEqual({ periodMinutes: 20, substitutions: { reentry: false } });
  });

  it("is deterministic for the same inputs", () => {
    expect(resolveMatchFormat(f7, { periods: 3 })).toEqual(resolveMatchFormat(f7, { periods: 3 }));
  });
});
