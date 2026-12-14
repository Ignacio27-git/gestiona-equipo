import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { failureMessage } from "@/app/equipos/[teamId]/_messages";
import { LiveConsole } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/LiveConsole";
import { liveRoster } from "@/application/match/live-view";
import { liveMatchFor } from "@/composition";

export const metadata: Metadata = { title: "Directo · Gestiona Equipo" };

/**
 * Live screen of a match. The format is the match's frozen one (D-37) and the first render uses the server instant,
 * so a reload shows the right clock; the console then takes over in the browser. Without a lineup the visitor goes to
 * set it first.
 */
export default async function LivePage({ params }: PageProps<"/equipos/[teamId]/partidos/[matchId]/directo">) {
  const { teamId, matchId } = await params;
  const loaded = exitIfRefused(await liveMatchFor({ teamId, matchId }));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { team, match, log, players, archivedPlayers, guests, renderedAt } = loaded.value;

  if (!log.some((event) => event.type === "lineup-set")) redirect(`/equipos/${teamId}/partidos/${matchId}/alineacion`);

  return (
    <LiveConsole
      teamId={teamId}
      matchId={matchId}
      ownName={team.name}
      opponent={match.opponent}
      isHome={match.isHome}
      format={match.format}
      roster={liveRoster({ kitId: match.kitId, players, archivedPlayers, guests })}
      initialLog={log}
      renderedAt={renderedAt}
      reportMeta={{ date: match.date, kickoffAt: match.kickoffAt, round: match.round, competition: match.competition }}
    />
  );
}
