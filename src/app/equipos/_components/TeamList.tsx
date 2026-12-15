import Link from "next/link";

import type { TeamSummary } from "@/application/access/team-summary";

function formatLabel({ playersOnField, periods, periodMinutes }: TeamSummary["format"]): string {
  return `Fútbol ${playersOnField} · ${periods} × ${periodMinutes} min`;
}

export function TeamList({ teams }: { teams: readonly TeamSummary[] }) {
  if (teams.length === 0) {
    return (
      <section className="flex flex-col gap-1 border-l-4 border-line-strong bg-board-2 px-4 py-3">
        <h2 className="type-title">Todavía no tienes equipos</h2>
        <p className="type-body text-ink-2">Pide al administrador del club que te asigne a un equipo.</p>
      </section>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {teams.map((team) => (
        <li key={team.id}>
          <Link
            href={`/equipos/${team.id}`}
            className="flex min-h-16 flex-col justify-center rounded-lg border-2 border-ink bg-board px-4 py-2"
          >
            <span className="type-team">{team.name}</span>
            <span className="type-body text-ink-2">{formatLabel(team.format)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
