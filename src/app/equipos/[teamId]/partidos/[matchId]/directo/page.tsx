import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { failureMessage } from "@/app/equipos/[teamId]/_messages";
import { formatClock } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/format-clock";
import { buildLiveView, liveRoster } from "@/application/match/live-view";
import { liveMatchFor } from "@/composition";

export const metadata: Metadata = { title: "Directo · Gestiona Equipo" };

/**
 * Live screen of a match. The format is the match's frozen one (D-37) and the clock is derived from the stored
 * instants at the render instant, so a reload shows the right time. Without a lineup the visitor goes to set it.
 * The interactive console arrives with the live components; this is the read-only first render.
 */
export default async function LivePage({ params }: PageProps<"/equipos/[teamId]/partidos/[matchId]/directo">) {
  const { teamId, matchId } = await params;
  const loaded = exitIfRefused(await liveMatchFor({ teamId, matchId }));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { match, log, players, archivedPlayers, guests, renderedAt } = loaded.value;

  if (!log.some((event) => event.type === "lineup-set")) redirect(`/equipos/${teamId}/partidos/${matchId}/alineacion`);

  const view = buildLiveView({
    log,
    format: match.format,
    roster: liveRoster({ kitId: match.kitId, players, archivedPlayers, guests }),
    now: renderedAt,
  });
  if (!view.ok) return <FormMessage error="No se ha podido leer el partido. Inténtalo de nuevo." />;
  const { clock, score, pitch, bench } = view.value;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline break-words">{match.opponent}</h1>
        <p className="type-body">{`Periodo ${Math.max(clock.period, 1)} de ${clock.periods} · ${formatClock(clock.elapsedSeconds)}`}</p>
        <p className="type-body">{`${score.own} - ${score.opponent}`}</p>
      </header>
      <section aria-labelledby="pitch-heading" className="flex flex-col gap-2">
        <h2 id="pitch-heading" className="type-label">En el campo</h2>
        <ul className="flex flex-col gap-1">
          {pitch.map((row) => (
            <li key={row.id} className="type-body">{row.name} <span>{`${row.minutes}'`}</span></li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="bench-heading" className="flex flex-col gap-2">
        <h2 id="bench-heading" className="type-label">Banquillo</h2>
        <ul className="flex flex-col gap-1">
          {bench.map((row) => (
            <li key={row.id} className="type-body">{row.name} <span>{`${row.minutes}'`}</span></li>
          ))}
        </ul>
      </section>
      <LinkButton href={`/equipos/${teamId}/partidos`} tone="outline" label="Volver a los partidos" />
    </>
  );
}
