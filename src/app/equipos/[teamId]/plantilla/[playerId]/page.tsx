import type { Metadata } from "next";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage } from "@/app/equipos/[teamId]/_messages";
import { PlayerForm } from "@/app/equipos/[teamId]/plantilla/_components/PlayerForm";
import { squadPlayerFor, teamDetailsFor } from "@/composition";

export const metadata: Metadata = { title: "Jugador · Gestiona Equipo" };

export default async function EditPlayerPage({ params, searchParams }: PageProps<"/equipos/[teamId]/plantilla/[playerId]">) {
  const [{ teamId, playerId }, { error }] = await Promise.all([params, searchParams]);
  const [playerResult, teamResult] = await Promise.all([squadPlayerFor({ teamId, playerId }), teamDetailsFor(teamId)]);
  const player = exitIfRefused(playerResult);
  const team = exitIfRefused(teamResult);
  if (!player.ok) return <FormMessage error={failureMessage(player.error)} />;
  if (!team.ok) return <FormMessage error={failureMessage(team.error)} />;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">{player.value.name}</h1>
        <p className="type-body text-ink-2">{team.value.name}</p>
      </header>
      <FormMessage error={errorForCode(error)} />
      <PlayerForm teamId={team.value.id} kits={team.value.kits} player={player.value} />
      <LinkButton href={`/equipos/${team.value.id}/plantilla`} tone="outline" label="Volver a la plantilla" />
    </>
  );
}
