import { FORMAT_PRESET_IDS, getFormatPreset, type FormatPresetId, type MatchFormat } from "@/domain/team";

/** "Fútbol 7 · 2 × 30 min": how a team's format is read on every access screen. */
export function formatLabel({ playersOnField, periods, periodMinutes }: MatchFormat): string {
  return `Fútbol ${playersOnField} · ${periods} × ${periodMinutes} min`;
}

export interface FormatOption {
  readonly id: FormatPresetId;
  readonly label: string;
}

/** The only formats a team can be created with (F7, F8, F11). */
export function formatOptions(): FormatOption[] {
  return FORMAT_PRESET_IDS.map((id) => ({ id, label: formatLabel(getFormatPreset(id)) }));
}
