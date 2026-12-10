import { MatchRow } from "@/app/equipos/[teamId]/partidos/_components/MatchRow";

type CalendarSectionProps = {
  teamId: string;
  heading: string;
  /** Accessible name of the list. */
  listLabel: string;
  matches: readonly {
    id: string;
    opponent: string;
    isHome: boolean;
    kitId: string | null;
    date: string;
    kickoffAt: number | null;
    round: number | null;
    competition: string | null;
  }[];
  /** Kit names by id, archived kits included, so a match keeps showing the kit it was created with. */
  kitNames: Readonly<Record<string, string>>;
  /** Shown when there are no matches; `null` hides the whole section instead. */
  empty: string | null;
  archived?: boolean;
};

/** One block of the calendar, in the order it is given. */
export function CalendarSection({ teamId, heading, listLabel, matches, kitNames, empty, archived = false }: CalendarSectionProps) {
  if (matches.length === 0 && empty === null) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="type-title">{heading}</h2>
      {matches.length === 0 ? (
        <p className="type-body text-ink-2">{empty}</p>
      ) : (
        <ul aria-label={listLabel} className="flex flex-col gap-3">
          {matches.map((match) => (
            <MatchRow
              key={match.id}
              teamId={teamId}
              match={match}
              kitName={match.kitId === null ? null : (kitNames[match.kitId] ?? null)}
              archived={archived}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
