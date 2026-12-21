import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { familyLinkAction } from "@/app/equipos/[teamId]/familias/actions";
import { FamilyLinkPanel } from "@/app/equipos/[teamId]/familias/_components/FamilyLinkPanel";
import { dateLabel, failureText } from "@/app/equipos/[teamId]/familias/_lib/family-link-state";
import { parseUuid } from "@/application/access/admin-guard";
import { familyLinkStatusFor, teamDetailsFor } from "@/composition";

export const metadata: Metadata = { title: "Enlace para familias · Gestiona Equipo" };

/**
 * The coach's side of the family link. Any member of the team or the club admin may open it; RLS decides, and a
 * team the viewer cannot see is a 404. The page only knows whether a link exists and its dates: the token itself
 * is never read back, so it cannot appear in this HTML (FL-6).
 */
export default async function FamilyLinkPage({ params }: PageProps<"/equipos/[teamId]/familias">) {
  const { teamId } = await params;
  const id = parseUuid(teamId);
  if (id === null) notFound();

  const [statusResult, teamResult] = await Promise.all([familyLinkStatusFor(id), teamDetailsFor(id)]);
  const loadedTeam = exitIfRefused(teamResult);
  const loaded = exitIfRefused(statusResult);
  if (!loaded.ok) return <FormMessage error={failureText(loaded.error)} />;
  if (!loadedTeam.ok) return <FormMessage error={failureText(loadedTeam.error)} />;

  const link = loaded.value;
  const status = link.active
    ? {
        active: true as const,
        createdLabel: dateLabel(link.createdAt),
        rotatedLabel: link.rotatedAt === null ? null : dateLabel(link.rotatedAt),
      }
    : { active: false as const };

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">Enlace para familias</h1>
        <p className="type-body text-ink-2">{loadedTeam.value.name}</p>
      </header>
      <FamilyLinkPanel teamId={id} status={status} action={familyLinkAction} />
      <LinkButton href={`/equipos/${id}`} tone="outline" label="Volver" />
    </>
  );
}
