import { kickoffLabel } from "@/app/_lib/kickoff-label";
import type { FamilyCalendarView } from "@/application/family/family-calendar";
import type { FamilyMatch } from "@/application/family/ports";

function MatchItem({ match }: { match: FamilyMatch }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border-2 border-ink bg-board p-3">
      <span className="type-body">{kickoffLabel(match)}</span>
      <span className="type-team break-words">{match.opponent}</span>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="type-label">{match.isHome ? "Local" : "Visitante"}</span>
        {match.round === null ? null : <span className="type-label text-ink-2">Jornada {match.round}</span>}
        {match.competition === null ? null : <span className="type-label break-words text-ink-2">{match.competition}</span>}
      </div>
    </li>
  );
}

function Section({ title, matches, empty }: { title: string; matches: readonly FamilyMatch[]; empty: string }) {
  return (
    <section aria-labelledby={`family-${title}`} className="flex flex-col gap-3">
      <h2 id={`family-${title}`} className="type-title">
        {title}
      </h2>
      {matches.length === 0 ? (
        <p className="type-body text-ink-2">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {matches.map((match) => (
            <MatchItem key={match.id} match={match} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * What a family sees: the team name and its calendar split into Próximos and Jugados. Only the whitelisted fields
 * of a match are rendered (date, time, opponent, home or away, round, competition): no score, venue, kit or player.
 */
export function FamilyCalendar({ view }: { view: FamilyCalendarView }) {
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="type-headline break-words">{view.teamName}</h1>
        <p className="type-body text-ink-2">Calendario de partidos</p>
      </header>
      <Section title="Próximos" matches={view.upcoming} empty="No hay partidos próximos." />
      <Section title="Jugados" matches={view.played} empty="Todavía no se ha jugado ningún partido." />
    </main>
  );
}
