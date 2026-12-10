import type { Metadata } from "next";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { NoKitsPrompt } from "@/app/equipos/[teamId]/_components/NoKitsPrompt";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage, noticeForCode } from "@/app/equipos/[teamId]/_messages";
import { SortControl } from "@/app/equipos/[teamId]/plantilla/_components/SortControl";
import { SquadRow } from "@/app/equipos/[teamId]/plantilla/_components/SquadRow";
import { readSortPreference } from "@/app/equipos/[teamId]/plantilla/_lib/sort-preference";
import { restorePlayerAction } from "@/app/equipos/[teamId]/plantilla/actions";
import { listTeamArchivedPlayers, listTeamSquad } from "@/composition";

export const metadata: Metadata = { title: "Plantilla · Gestiona Equipo" };

/** Numbers worn by more than one of the listed players in the shown kit. */
function repeatedNumbers(players: readonly { shirtNumbers: Readonly<Record<string, number>> }[], kitId: string | undefined) {
  const counts = new Map<number, number>();
  if (kitId === undefined) return counts;
  for (const { shirtNumbers } of players) {
    const number = shirtNumbers[kitId];
    if (number !== undefined) counts.set(number, (counts.get(number) ?? 0) + 1);
  }
  return counts;
}

export default async function SquadPage({ params, searchParams }: PageProps<"/equipos/[teamId]/plantilla">) {
  const [{ teamId }, { aviso, error, orden, equipacion }] = await Promise.all([params, searchParams]);
  const sort = await readSortPreference(orden);
  const kit = typeof equipacion === "string" ? equipacion : undefined;
  const [squadResult, archivedResult] = await Promise.all([
    listTeamSquad({ teamId, sort, kitId: kit }),
    listTeamArchivedPlayers({ teamId }),
  ]);
  const loaded = exitIfRefused(squadResult);
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { team, players, kitId } = loaded.value;
  const archived = archivedResult.ok ? archivedResult.value : [];
  const manual = loaded.value.sort === "manual";
  const repeated = repeatedNumbers(players, kitId);

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">Plantilla</h1>
        <p className="type-body text-ink-2">{team.name}</p>
      </header>
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />
      {team.kits.length === 0 ? <NoKitsPrompt teamId={team.id} /> : null}

      <LinkButton href={`/equipos/${team.id}/plantilla/nuevo`} tone="primary" label="Añadir jugador" />

      {players.length === 0 ? (
        <p className="type-body text-ink-2">Todavía no hay jugadores. Añade el primero.</p>
      ) : (
        <section className="flex flex-col gap-3">
          <SortControl teamId={team.id} sort={loaded.value.sort} kits={team.kits} kitId={kitId} />
          {manual ? null : <p className="type-body text-ink-2">Para reordenar a mano, elige el orden Manual.</p>}
          <ul aria-label="Jugadores" className="flex flex-col gap-3">
            {players.map((player, index) => {
              const number = kitId === undefined ? undefined : player.shirtNumbers[kitId];
              return (
                <SquadRow
                  key={player.id}
                  teamId={team.id}
                  player={player}
                  number={number}
                  clash={number !== undefined && (repeated.get(number) ?? 0) > 1}
                  reorder={manual ? { canMoveUp: index > 0, canMoveDown: index < players.length - 1 } : null}
                />
              );
            })}
          </ul>
        </section>
      )}

      {archived.length === 0 ? null : (
        <section className="flex flex-col gap-3">
          <h2 className="type-title">Archivados</h2>
          <ul aria-label="Jugadores archivados" className="flex flex-col gap-3">
            {archived.map((player) => (
              <li key={player.id} className="flex items-center justify-between gap-3 rounded-lg border-2 border-line-strong bg-board px-4 py-2">
                <span className="type-team min-w-0 break-words">{player.name}</span>
                <form action={restorePlayerAction}>
                  <input type="hidden" name="teamId" value={team.id} />
                  <input type="hidden" name="playerId" value={player.id} />
                  <ActionButton tone="outline" label="Recuperar" submit hug ariaLabel={`Recuperar a ${player.name}`} />
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LinkButton href={`/equipos/${team.id}`} tone="outline" label="Volver al equipo" />
    </>
  );
}
