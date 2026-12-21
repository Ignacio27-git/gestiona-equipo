import type { LocalDate } from "./match";

/** What the split reads of a match: an id for stable ties, the Madrid-local day and the kickoff instant. */
export interface CalendarEntry {
  readonly id: string;
  readonly date: LocalDate;
  readonly kickoffAt: number | null;
}

export interface Calendar<T extends CalendarEntry> {
  readonly upcoming: readonly T[];
  readonly played: readonly T[];
}

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Timed matches before date-only ones; timed ones by kickoff instant in the requested direction. */
function compareWithinDay(a: CalendarEntry, b: CalendarEntry, direction: 1 | -1): number {
  if (a.kickoffAt !== null && b.kickoffAt !== null && a.kickoffAt !== b.kickoffAt) {
    return direction * (a.kickoffAt - b.kickoffAt);
  }
  if ((a.kickoffAt === null) !== (b.kickoffAt === null)) return a.kickoffAt === null ? 1 : -1;
  return 0;
}

function comparer(direction: 1 | -1) {
  return (a: CalendarEntry, b: CalendarEntry): number =>
    direction * compareText(a.date, b.date) || compareWithinDay(a, b, direction) || compareText(a.id, b.id);
}

/**
 * Splits non-archived matches around Madrid's `today` (D-37): a match is upcoming while its Madrid-local day
 * is today or later, so a match today stays upcoming until local midnight, timed or not. Upcoming runs
 * soonest first, played most recent first; ties end on the id so the result never depends on input order.
 */
export function splitCalendar<T extends CalendarEntry>(matches: readonly T[], today: LocalDate): Calendar<T> {
  return {
    upcoming: matches.filter((match) => match.date >= today).sort(comparer(1)),
    played: matches.filter((match) => match.date < today).sort(comparer(-1)),
  };
}
