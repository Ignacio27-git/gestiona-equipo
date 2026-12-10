import type { Metadata } from "next";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage, noticeForCode } from "@/app/equipos/[teamId]/_messages";
import { CalendarSection } from "@/app/equipos/[teamId]/partidos/_components/CalendarSection";
import { calendarFor } from "@/composition";

export const metadata: Metadata = { title: "Partidos · Gestiona Equipo" };

export default async function CalendarPage({ params, searchParams }: PageProps<"/equipos/[teamId]/partidos">) {
  const [{ teamId }, { aviso, error }] = await Promise.all([params, searchParams]);
  const loaded = exitIfRefused(await calendarFor(teamId));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { team, upcoming, played, archived } = loaded.value;
  // Archived kits resolve by id too, so a match keeps showing the kit it was created with (D-36).
  const kitNames = Object.fromEntries([...team.kits, ...team.archivedKits].map((kit) => [kit.id, kit.name]));
  const section = { teamId: team.id, kitNames };

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">Partidos</h1>
        <p className="type-body text-ink-2">{team.name}</p>
      </header>
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />

      <LinkButton href={`/equipos/${team.id}/partidos/nuevo`} tone="primary" label="Añadir partido" />

      <CalendarSection
        {...section}
        heading="Próximos"
        listLabel="Partidos próximos"
        matches={upcoming}
        empty="No hay partidos próximos. Añade el primero."
      />
      <CalendarSection
        {...section}
        heading="Jugados"
        listLabel="Partidos jugados"
        matches={played}
        empty="Todavía no hay partidos jugados."
      />
      <CalendarSection {...section} heading="Archivados" listLabel="Partidos archivados" matches={archived} empty={null} archived />

      <LinkButton href={`/equipos/${team.id}`} tone="outline" label="Volver al equipo" />
    </>
  );
}
