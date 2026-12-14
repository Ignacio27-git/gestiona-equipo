import Link from "next/link";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { restoreMatchAction } from "@/app/equipos/[teamId]/partidos/actions";
import { kickoffLabel } from "@/app/equipos/[teamId]/partidos/_lib/kickoff-label";

type MatchRowProps = {
  teamId: string;
  match: {
    id: string;
    opponent: string;
    isHome: boolean;
    date: string;
    kickoffAt: number | null;
    round: number | null;
    competition: string | null;
  };
  /** Name of the kit the match uses, when it has one. */
  kitName: string | null;
  /** An archived match can be seen and restored, not edited. */
  archived?: boolean;
};

/**
 * One match of the calendar: rival, venue, Madrid kickoff and the optional round, competition and kit.
 * Active matches lead to their edit page and to the live match (lineup first); archived ones to a read-only page, with Recuperar in the row.
 */
export function MatchRow({ teamId, match, kitName, archived = false }: MatchRowProps) {
  const href = `/equipos/${teamId}/partidos/${match.id}`;
  return (
    <li className="flex flex-col gap-3 rounded-lg border-2 border-ink bg-board p-3">
      <div className="flex flex-col gap-1">
        <span className="type-team break-words">{match.opponent}</span>
        <span className="type-body">{kickoffLabel(match)}</span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="type-label">{match.isHome ? "Local" : "Visitante"}</span>
          {match.round === null ? null : <span className="type-label text-ink-2">Jornada {match.round}</span>}
          {match.competition === null ? null : <span className="type-label break-words text-ink-2">{match.competition}</span>}
          {kitName === null ? null : <span className="type-label text-ink-2">{kitName}</span>}
        </div>
      </div>
      {archived ? (
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={href}
            aria-label={`Ver partido contra ${match.opponent}`}
            className="action type-action min-h-14"
            data-tone="outline"
          >
            <span>Ver</span>
          </Link>
          <form action={restoreMatchAction} className="contents">
            <input type="hidden" name="teamId" value={teamId} />
            <input type="hidden" name="matchId" value={match.id} />
            <ActionButton tone="outline" label="Recuperar" submit ariaLabel={`Recuperar partido contra ${match.opponent}`} />
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={href}
            aria-label={`Editar partido contra ${match.opponent}`}
            className="action type-action min-h-14"
            data-tone="outline"
          >
            <span>Editar</span>
          </Link>
          <Link
            href={`${href}/directo`}
            aria-label={`Alineación y directo contra ${match.opponent}`}
            className="action type-action min-h-14"
            data-tone="primary"
          >
            <span>Directo</span>
          </Link>
        </div>
      )}
    </li>
  );
}
