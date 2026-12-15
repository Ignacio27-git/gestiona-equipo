import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { restoreMatchAction } from "@/app/equipos/[teamId]/partidos/actions";
import { kickoffLabel } from "@/app/equipos/[teamId]/partidos/_lib/kickoff-label";
import { formatLabel } from "@/application/access/format-options";
import type { Match } from "@/domain/match";

type ArchivedMatchProps = { teamId: string; match: Match; kitName: string | null };

/** What an archived match was, read-only: it can only be recovered, and edited again after that. */
export function ArchivedMatch({ teamId, match, kitName }: ArchivedMatchProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">Este partido está archivado. Recupéralo para poder editarlo.</p>
      <ul aria-label="Datos del partido" className="flex flex-col gap-2 rounded-lg border-2 border-line-strong bg-board p-3">
        <li className="type-body">{kickoffLabel(match)}</li>
        <li className="type-label">{match.isHome ? "Local" : "Visitante"}</li>
        {match.round === null ? null : <li className="type-label text-ink-2">Jornada {match.round}</li>}
        {match.competition === null ? null : <li className="type-label break-words text-ink-2">{match.competition}</li>}
        {kitName === null ? null : <li className="type-label text-ink-2">{kitName}</li>}
        <li className="type-label text-ink-2">{formatLabel(match.format)}</li>
      </ul>
      <form action={restoreMatchAction} className="flex flex-col">
        <input type="hidden" name="teamId" value={teamId} />
        <input type="hidden" name="matchId" value={match.id} />
        <ActionButton tone="primary" label="Recuperar partido" submit />
      </form>
    </div>
  );
}
