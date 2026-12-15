import type { Metadata } from "next";
import Link from "next/link";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { redirectIfRefused } from "@/app/admin/_guard";
import { errorForCode, failureMessage } from "@/app/admin/_messages";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { formatLabel } from "@/application/access/format-options";
import { listAllTeams } from "@/composition";

export const metadata: Metadata = { title: "Equipos · Gestiona Equipo" };

export default async function TeamsPage({ searchParams }: PageProps<"/admin/equipos">) {
  const { error } = await searchParams;
  const result = redirectIfRefused(await listAllTeams());
  if (!result.ok) return <FormMessage error={failureMessage(result.error)} />;

  return (
    <>
      <h1 className="type-headline">Equipos</h1>
      <FormMessage error={errorForCode(error)} />
      <LinkButton href="/admin/equipos/nuevo" tone="primary" label="Nuevo equipo" />
      {result.value.length === 0 ? (
        <section className="flex flex-col gap-1 border-l-4 border-line-strong bg-board-2 px-4 py-3">
          <h2 className="type-title">Todavía no hay equipos</h2>
          <p className="type-body text-ink-2">Crea el primero con el botón de arriba.</p>
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {result.value.map((team) => (
            <li key={team.id}>
              <Link
                href={`/admin/equipos/${team.id}`}
                className="flex min-h-16 flex-col justify-center rounded-lg border-2 border-ink bg-board px-4 py-2"
              >
                <span className="type-team">{team.name}</span>
                <span className="type-body text-ink-2">{formatLabel(team.format)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
