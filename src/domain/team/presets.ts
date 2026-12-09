import type { MatchFormat } from "./match-format";

export const FORMAT_PRESET_IDS = ["F7", "F8", "F11"] as const;

export type FormatPresetId = (typeof FORMAT_PRESET_IDS)[number];

function deepFreeze<T extends object>(value: T): T {
  for (const child of Object.values(value)) {
    if (typeof child === "object" && child !== null) deepFreeze(child);
  }
  return Object.freeze(value);
}

/** Starting points offered to the club admin; the team still stores its own explicit format. */
export const FORMAT_PRESETS: Readonly<Record<FormatPresetId, MatchFormat>> = deepFreeze({
  F7: {
    playersOnField: 7,
    periods: 2,
    periodMinutes: 30,
    substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
  },
  F8: {
    playersOnField: 8,
    periods: 2,
    periodMinutes: 30,
    substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
  },
  F11: {
    playersOnField: 11,
    periods: 2,
    periodMinutes: 45,
    substitutions: { reentry: false, maxSubstitutions: { kind: "unset" } },
  },
});

export function getFormatPreset(id: FormatPresetId): MatchFormat {
  return FORMAT_PRESETS[id];
}
