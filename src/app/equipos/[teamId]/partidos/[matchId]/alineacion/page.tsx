import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage, noticeForCode } from "@/app/equipos/[teamId]/_messages";
import { liveMatchFor } from "@/composition";

export const metadata: Metadata = { title: "Alineación · Gestiona Equipo" };

/**
 * Lineup screen of a match (before kickoff). Once a period has started the call-up and the guests are fixed, so the
 * visitor goes to the live console. The interactive editor and the guest form arrive with the live components.
 */
export default async function LineupPage({
  params,
  searchParams,
}: PageProps<"/equipos/[teamId]/partidos/[matchId]/alineacion">) {
  const [{ teamId, matchId }, { error, aviso }] = await Promise.all([params, searchParams]);
  const loaded = exitIfRefused(await liveMatchFor({ teamId, matchId }));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { match, log, players, guests } = loaded.value;

  const base = `/equipos/${teamId}/partidos/${matchId}`;
  if (log.some((event) => event.type === "period-started")) redirect(`${base}/directo`);
  const hasLineup = log.some((event) => event.type === "lineup-set");

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline break-words">Alineación · {match.opponent}</h1>
      </header>
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />
      <section aria-labelledby="squad-heading" className="flex flex-col gap-2">
        <h2 id="squad-heading" className="type-label">Plantilla</h2>
        <ul className="flex flex-col gap-1">
          {players.map((player) => (
            <li key={player.id} className="type-body">{player.name}</li>
          ))}
        </ul>
      </section>
      {guests.length === 0 ? null : (
        <section aria-labelledby="guests-heading" className="flex flex-col gap-2">
          <h2 id="guests-heading" className="type-label">Invitados</h2>
          <ul className="flex flex-col gap-1">
            {guests.map((guest) => (
              <li key={guest.id} className="type-body">{guest.name}</li>
            ))}
          </ul>
        </section>
      )}
      {hasLineup ? <LinkButton href={`${base}/directo`} tone="primary" label="Ir al partido en directo" /> : null}
      <LinkButton href={`/equipos/${teamId}/partidos`} tone="outline" label="Volver a los partidos" />
    </>
  );
}
