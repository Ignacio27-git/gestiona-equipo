import { kickoffLabel } from "@/app/_lib/kickoff-label";
import type { FamilyCalendarMatch, FamilyCalendarView, FamilyGoalRow, FamilyResult } from "@/application/family/family-calendar";
import { formatNumbers } from "@/application/stats/presentation";

/** One row of the scoreboard: the team name on the left (it may wrap) and its goals, large, on the right. */
function ScoreRow({ side, name, goals }: { side: "home" | "away"; name: string; goals: number }) {
  return (
    <div data-side={side} className="flex items-center justify-between gap-3 px-3 py-2">
      <span className="type-team min-w-0 break-words">{name}</span>
      <span className="type-headline shrink-0 text-right tabular-nums">{goals}</span>
    </div>
  );
}

/**
 * The result of a played match as a two-row scoreboard, home team on top. The drawn board is hidden from assistive
 * technology and replaced by one sentence that reads the result in the same order. A past match without a known result
 * says so instead.
 */
function ResultBoard({ match, teamName }: { match: FamilyCalendarMatch; teamName: string }) {
  const result: FamilyResult = match.result;
  if (result === null) return null;
  if (result.kind === "pending") return <span className="type-label text-ink-2">Resultado pendiente</span>;
  const [homeName, awayName] = match.isHome ? [teamName, match.opponent] : [match.opponent, teamName];
  return (
    <div>
      <p className="sr-only">
        Resultado: {homeName} {result.home}, {awayName} {result.away}
      </p>
      <div aria-hidden="true" className="flex flex-col divide-y divide-line rounded-md border border-line">
        <ScoreRow side="home" name={homeName} goals={result.home} />
        <ScoreRow side="away" name={awayName} goals={result.away} />
      </div>
    </div>
  );
}

function MatchItem({ match, teamName }: { match: FamilyCalendarMatch; teamName: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border-2 border-ink bg-board p-3">
      <span className="type-body">{kickoffLabel(match)}</span>
      {match.result?.kind === "score" ? null : <span className="type-team break-words">{match.opponent}</span>}
      <ResultBoard match={match} teamName={teamName} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="type-label">{match.isHome ? "Local" : "Visitante"}</span>
        {match.round === null ? null : <span className="type-label text-ink-2">Jornada {match.round}</span>}
        {match.competition === null ? null : <span className="type-label break-words text-ink-2">{match.competition}</span>}
      </div>
    </li>
  );
}

function Section({ title, matches, empty, teamName }: { title: string; matches: readonly FamilyCalendarMatch[]; empty: string; teamName: string }) {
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
            <MatchItem key={match.id} match={match} teamName={teamName} />
          ))}
        </ul>
      )}
    </section>
  );
}

function GoalItem({ row }: { row: FamilyGoalRow }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border-2 border-ink bg-board p-3">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="type-body break-words">{row.name}</span>
        {row.guest ? <span className="type-label text-ink-2">Invitado</span> : null}
        {row.numbers.length === 0 ? null : (
          <span className="type-label text-ink-2">
            {row.numbers.length === 1 ? "Dorsal" : "Dorsales"} {formatNumbers(row.numbers)}
          </span>
        )}
      </div>
      <span className="type-headline shrink-0 tabular-nums">
        {row.goals}
        <span className="sr-only">{row.goals === 1 ? " gol" : " goles"}</span>
      </span>
    </li>
  );
}

function GoalsSection({ goals }: { goals: readonly FamilyGoalRow[] }) {
  return (
    <section aria-labelledby="family-goals" className="flex flex-col gap-3">
      <h2 id="family-goals" className="type-title">
        Goles de la temporada
      </h2>
      {goals.length === 0 ? (
        <p className="type-body text-ink-2">Todavía no hay goles registrados.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {goals.map((row) => (
            <GoalItem key={`${row.guest ? "guest" : "player"}:${row.name}`} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * What a family sees: the team name, its calendar split into Próximos and Jugados (a finished match shows its score,
 * home team first; a past match without a known result says so) and the season goals of the squad. Only whitelisted
 * data is rendered: never minutes, matches played, lineup, venue, kit, internal ids or any route to the minutes report.
 */
export function FamilyCalendar({ view }: { view: FamilyCalendarView }) {
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="type-headline break-words">{view.teamName}</h1>
        <p className="type-body text-ink-2">Calendario de partidos</p>
      </header>
      <Section title="Próximos" matches={view.upcoming} empty="No hay partidos próximos." teamName={view.teamName} />
      <Section title="Jugados" matches={view.played} empty="Todavía no se ha jugado ningún partido." teamName={view.teamName} />
      <GoalsSection goals={view.goals} />
    </main>
  );
}
