import type { Metadata } from "next";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { KitList } from "@/app/equipos/[teamId]/_components/KitList";
import { errorForCode, failureMessage, noticeForCode } from "@/app/equipos/[teamId]/_messages";
import { formatLabel } from "@/application/access/format-options";
import { currentViewer, teamDetailsFor } from "@/composition";

export const metadata: Metadata = { title: "Equipo · Gestiona Equipo" };

export default async function TeamHubPage({ params, searchParams }: PageProps<"/equipos/[teamId]">) {
  const [{ teamId }, { aviso, error, confirmar, equipacion }] = await Promise.all([params, searchParams]);
  const [result, viewer] = await Promise.all([teamDetailsFor(teamId), currentViewer()]);
  const loaded = exitIfRefused(result);
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const team = loaded.value;
  const confirmKitId = confirmar === "archivar" && typeof equipacion === "string" ? equipacion : undefined;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">{team.name}</h1>
        <p className="type-body text-ink-2">{formatLabel(team.format)}</p>
      </header>
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />

      <nav aria-label="Gestión del equipo" className="grid grid-cols-1 gap-2">
        <LinkButton href={`/equipos/${team.id}/plantilla`} tone="primary" label="Plantilla" />
        <LinkButton href={`/equipos/${team.id}/partidos`} tone="primary" label="Partidos" />
        <LinkButton href={`/equipos/${team.id}/estadisticas`} tone="primary" label="Estadísticas" />
        <LinkButton href={`/equipos/${team.id}/familias`} tone="outline" label="Enlace para familias" />
        {viewer?.isClubAdmin ? <LinkButton href={`/equipos/${team.id}/formato`} tone="outline" label="Formato y reglas" /> : null}
      </nav>

      <KitList teamId={team.id} kits={team.kits} archivedKits={team.archivedKits} confirmKitId={confirmKitId} />
      <LinkButton href="/equipos" tone="outline" label="Mis equipos" />
    </>
  );
}
