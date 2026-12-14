import { describe, expect, it } from "vitest";
import { FORMAT_PRESET_IDS, FORMAT_PRESETS, getFormatPreset } from "./presets";
import { validateMatchFormat } from "./match-format";

describe("format presets", () => {
  it("F7 is 7 players, 2 periods of 30 min, reentry true, unlimited substitutions", () => {
    expect(getFormatPreset("F7")).toEqual({
      playersOnField: 7,
      periods: 2,
      periodMinutes: 30,
      substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
    });
  });

  it("F8 is 8 players, 2 periods of 30 min, reentry true, unlimited substitutions", () => {
    expect(getFormatPreset("F8")).toEqual({
      playersOnField: 8,
      periods: 2,
      periodMinutes: 30,
      substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
    });
  });

  it("F11 is 11 players, 2 periods of 45 min, reentry false, limit unset", () => {
    expect(getFormatPreset("F11")).toEqual({
      playersOnField: 11,
      periods: 2,
      periodMinutes: 45,
      substitutions: { reentry: false, maxSubstitutions: { kind: "unset" } },
    });
  });

  it("lists the preset ids in order and exposes the same objects through FORMAT_PRESETS", () => {
    expect(FORMAT_PRESET_IDS).toEqual(["F7", "F8", "F11"]);
    for (const id of FORMAT_PRESET_IDS) {
      expect(getFormatPreset(id)).toBe(FORMAT_PRESETS[id]);
    }
  });

  it.each(FORMAT_PRESET_IDS)("%s is deep-frozen and rejects mutation", (id) => {
    const preset = FORMAT_PRESETS[id] as unknown as {
      playersOnField: number;
      substitutions: { reentry: boolean; maxSubstitutions: { kind: string } };
    };
    expect(Object.isFrozen(preset)).toBe(true);
    expect(Object.isFrozen(preset.substitutions)).toBe(true);
    expect(Object.isFrozen(preset.substitutions.maxSubstitutions)).toBe(true);
    const before = structuredClone(preset);
    expect(() => {
      preset.playersOnField = 1;
    }).toThrow(TypeError);
    expect(() => {
      preset.substitutions.reentry = !preset.substitutions.reentry;
    }).toThrow(TypeError);
    expect(() => {
      preset.substitutions.maxSubstitutions.kind = "unset";
    }).toThrow(TypeError);
    expect(preset).toEqual(before);
  });

  it.each(FORMAT_PRESET_IDS)("%s passes validateMatchFormat", (id) => {
    expect(validateMatchFormat(FORMAT_PRESETS[id])).toEqual({ ok: true, value: FORMAT_PRESETS[id] });
  });
});
