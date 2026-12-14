import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { FormatForm } from "@/app/equipos/[teamId]/_components/FormatForm";
import { errorForCode, failureMessage, noticeForCode } from "@/app/equipos/[teamId]/_messages";
import { parseUuid } from "@/application/access/admin-guard";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import { currentViewer, teamDetailsFor } from "@/composition";

export const metadata: Metadata = { title: "Formato y reglas · Gestiona Equipo" };

/** Club admin only (TFS-2): a coach is sent back to the team with a refusal, before anything is read. */
export default async function FormatPage({ params, searchParams }: PageProps<"/equipos/[teamId]/formato">) {
  const [{ teamId }, { aviso, error }] = await Promise.all([params, searchParams]);
  const id = parseUuid(teamId);
  if (id === null) notFound();
  const viewer = await currentViewer();
  if (viewer === null) redirect(SESSION_EXPIRED_LOGIN);
  if (!viewer.isClubAdmin) redirect(`/equipos/${id}?error=sin-permiso`);

  const loaded = exitIfRefused(await teamDetailsFor(id));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const team = loaded.value;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">Formato y reglas</h1>
        <p className="type-body text-ink-2">{team.name}</p>
      </header>
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />
      <FormatForm team={team} />
      <LinkButton href={`/equipos/${team.id}`} tone="outline" label="Volver" />
    </>
  );
}
