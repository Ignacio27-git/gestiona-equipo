import type { Metadata } from "next";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage } from "@/app/equipos/[teamId]/_messages";
import { PlayerForm } from "@/app/equipos/[teamId]/plantilla/_components/PlayerForm";
import { teamDetailsFor } from "@/composition";

export const metadata: Metadata = { title: "Añadir jugador · Gestiona Equipo" };

export default async function NewPlayerPage({ params, searchParams }: PageProps<"/equipos/[teamId]/plantilla/nuevo">) {
  const [{ teamId }, { error }] = await Promise.all([params, searchParams]);
  const loaded = exitIfRefused(await teamDetailsFor(teamId));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const team = loaded.value;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">Añadir jugador</h1>
        <p className="type-body text-ink-2">{team.name}</p>
      </header>
      <FormMessage error={errorForCode(error)} />
      <PlayerForm teamId={team.id} kits={team.kits} />
      <LinkButton href={`/equipos/${team.id}/plantilla`} tone="outline" label="Volver a la plantilla" />
    </>
  );
}
