import {
  FORMAT_PRESET_IDS,
  getFormatPreset,
  PLAYERS_ON_FIELD_OPTIONS,
  type FormatPresetId,
  type MatchFormat,
} from "@/domain/team";

/** "Fútbol 7": how a team size is named wherever it is read or chosen. */
export function playersOnFieldLabel(playersOnField: number): string {
  return `Fútbol ${playersOnField}`;
}

export interface PlayersOnFieldOption {
  readonly value: number;
  readonly label: string;
}

/** The team sizes a team can choose (7, 8 and 11), each with its label. */
export function playersOnFieldOptions(): PlayersOnFieldOption[] {
  return PLAYERS_ON_FIELD_OPTIONS.map((value) => ({ value, label: playersOnFieldLabel(value) }));
}

/** "Fútbol 7 · 2 × 30 min": how a team's format is read on every access screen. */
export function formatLabel({ playersOnField, periods, periodMinutes }: MatchFormat): string {
  return `${playersOnFieldLabel(playersOnField)} · ${periods} × ${periodMinutes} min`;
}

export interface FormatOption {
  readonly id: FormatPresetId;
  readonly label: string;
}

/** The only formats a team can be created with (F7, F8, F11). */
export function formatOptions(): FormatOption[] {
  return FORMAT_PRESET_IDS.map((id) => ({ id, label: formatLabel(getFormatPreset(id)) }));
}
