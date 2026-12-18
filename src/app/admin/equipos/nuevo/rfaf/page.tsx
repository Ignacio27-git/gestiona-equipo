import type { Metadata } from "next";

import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { requireAdmin } from "@/app/admin/_guard";
import { RfafTeamForm } from "@/app/admin/equipos/nuevo/rfaf/RfafTeamForm";
import { formatOptions } from "@/application/access/format-options";

export const metadata: Metadata = { title: "Nuevo equipo desde la RFAF · Gestiona Equipo" };

// The import may take up to 45 s (composition deadline); on a page this value governs its Server Actions.
export const maxDuration = 60;

export default async function RfafNewTeamPage() {
  await requireAdmin();

  return (
    <>
      <h1 className="type-headline">Nuevo equipo desde la RFAF</h1>
      <p className="type-body text-ink-2">
        Pega el enlace del equipo y el del calendario en rfaf.es. Verás la plantilla y los partidos antes de crear nada; solo se guardan los dos enlaces.
      </p>
      <RfafTeamForm options={formatOptions()} />
      <LinkButton href="/admin/equipos/nuevo" tone="outline" label="Volver" />
    </>
  );
}
