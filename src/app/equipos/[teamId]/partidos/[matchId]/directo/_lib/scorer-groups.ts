import type { LiveRosterEntry } from "@/application/match/live-view";

export interface PickerPlayer {
  readonly id: string;
  readonly name: string;
  readonly number: number | null;
}

export interface ScorerGroups {
  readonly pitch: readonly PickerPlayer[];
  readonly bench: readonly PickerPlayer[];
  readonly guests: readonly PickerPlayer[];
}

const pickerPlayer = ({ id, name, number }: LiveRosterEntry): PickerPlayer => ({ id, name, number });

/**
 * The scorer picker's three lists: field and bench in the console's own order without guests, then the match's guests
 * in roster order (MG5.1: the picker never creates anybody, it only offers who the match already has).
 */
export function scorerGroups(
  view: { readonly pitch: readonly LiveRosterEntry[]; readonly bench: readonly LiveRosterEntry[] },
  roster: readonly LiveRosterEntry[],
): ScorerGroups {
  return {
    pitch: view.pitch.filter((row) => !row.guest).map(pickerPlayer),
    bench: view.bench.filter((row) => !row.guest).map(pickerPlayer),
    guests: roster.filter((entry) => entry.guest).map(pickerPlayer),
  };
}
