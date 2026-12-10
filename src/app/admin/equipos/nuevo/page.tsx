import type { Metadata } from "next";

import { requireAdmin } from "@/app/admin/_guard";
import { CreateTeamForm } from "@/app/admin/equipos/nuevo/CreateTeamForm";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { formatOptions } from "@/application/access/format-options";

export const metadata: Metadata = { title: "Nuevo equipo · Gestiona Equipo" };

export default async function NewTeamPage() {
  await requireAdmin();

  return (
    <>
      <h1 className="type-headline">Nuevo equipo</h1>
      <p className="type-body text-ink-2">Elige el formato del partido. Los ajustes finos del equipo llegarán en otro paso.</p>
      <CreateTeamForm options={formatOptions()} />
      <LinkButton href="/admin/equipos" tone="outline" label="Volver" />
    </>
  );
}
