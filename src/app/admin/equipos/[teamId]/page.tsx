import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { redirectIfRefused } from "@/app/admin/_guard";
import { assignCoachAction, removeCoachAction } from "@/app/admin/equipos/actions";
import { errorForCode, failureMessage, noticeForCode } from "@/app/admin/_messages";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { formatLabel } from "@/application/access/format-options";
import { rfafSourceStatus, teamAssignmentsFor } from "@/composition";
import { RfafImportForm } from "@/app/admin/equipos/[teamId]/RfafImportForm";
import { RfafRefreshForm } from "@/app/admin/equipos/[teamId]/RfafRefreshForm";

export const metadata: Metadata = { title: "Equipo · Gestiona Equipo" };

// An import or a refresh may take up to 45 s (composition deadline); on a page this value governs its Server Actions.
export const maxDuration = 60;

export default async function TeamPage({ params, searchParams }: PageProps<"/admin/equipos/[teamId]">) {
  const [{ teamId }, { aviso, error }] = await Promise.all([params, searchParams]);
  const result = redirectIfRefused(await teamAssignmentsFor(teamId));
  if (!result.ok) {
    if (result.error.kind === "not-found") notFound();
    return <FormMessage error={failureMessage(result.error)} />;
  }
  const { team, members, available } = result.value;
  const source = await rfafSourceStatus(team.id);

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">{team.name}</h1>
        <p className="type-body text-ink-2">{formatLabel(team.format)}</p>
      </header>
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />

      <nav aria-label="Gestión del equipo" className="grid grid-cols-1 gap-2">
        <LinkButton href={`/equipos/${team.id}/plantilla`} tone="primary" label="Plantilla" />
        <LinkButton href={`/equipos/${team.id}/formato`} tone="outline" label="Formato y reglas" />
        <LinkButton href={`/equipos/${team.id}`} tone="outline" label="Equipaciones" />
      </nav>

      <section className="flex flex-col gap-3">
        {source.ok && source.value.hasSource ? (
          <>
            <h2 className="type-title">Actualizar desde la RFAF</h2>
            <p className="type-body text-ink-2">
              Consulta la RFAF con los enlaces guardados y te enseña qué cambiaría antes de aplicar nada. Solo se añade lo que falta y se vincula lo
              que ya tienes: lo demás no se cambia ni se borra.
            </p>
            <RfafRefreshForm teamId={team.id} />
          </>
        ) : (
          <>
            <h2 className="type-title">Importar desde la RFAF</h2>
            <p className="type-body text-ink-2">
              Añade la plantilla y los partidos de la RFAF. Solo se insertan los que faltan: lo que ya tienes no se cambia ni se borra.
            </p>
            {source.ok ? <RfafImportForm teamId={team.id} hasSource={false} /> : <FormMessage error={failureMessage(source.error)} />}
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-title">Entrenadores</h2>
        {members.length === 0 ? (
          <p className="type-body text-ink-2">Este equipo todavía no tiene entrenadores.</p>
        ) : (
          <ul aria-label="Entrenadores del equipo" className="flex flex-col gap-3">
            {members.map((member) => (
              <li key={member.userId} className="flex items-center justify-between gap-3 rounded-lg border-2 border-ink bg-board px-4 py-2">
                <span className="type-team">{member.displayName}</span>
                <form action={removeCoachAction}>
                  <input type="hidden" name="teamId" value={team.id} />
                  <input type="hidden" name="userId" value={member.userId} />
                  <ActionButton tone="outline" label="Quitar" submit hug />
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-title">Añadir entrenador</h2>
        {available.length === 0 ? (
          <p className="type-body text-ink-2">No hay más cuentas activas que añadir.</p>
        ) : (
          <ul aria-label="Cuentas que se pueden añadir" className="flex flex-col gap-3">
            {available.map((account) => (
              <li key={account.userId} className="flex items-center justify-between gap-3 rounded-lg border-2 border-line-strong bg-board px-4 py-2">
                <span className="flex min-w-0 flex-col">
                  <span className="type-team">{account.displayName}</span>
                  <span className="type-body truncate text-ink-2">{account.email}</span>
                </span>
                <form action={assignCoachAction}>
                  <input type="hidden" name="teamId" value={team.id} />
                  <input type="hidden" name="userId" value={account.userId} />
                  <ActionButton tone="primary" label="Añadir" submit hug />
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
      <LinkButton href="/admin/equipos" tone="outline" label="Volver" />
    </>
  );
}
