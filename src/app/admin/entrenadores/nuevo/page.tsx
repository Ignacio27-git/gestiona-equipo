import type { Metadata } from "next";

import { requireAdmin } from "@/app/admin/_guard";
import { CreateCoachForm } from "@/app/admin/entrenadores/nuevo/CreateCoachForm";
import { LinkButton } from "@/app/_components/link-button/LinkButton";

export const metadata: Metadata = { title: "Nuevo entrenador · Gestiona Equipo" };

export default async function NewCoachPage() {
  await requireAdmin();

  return (
    <>
      <h1 className="type-headline">Nuevo entrenador</h1>
      <p className="type-body text-ink-2">
        Crea la cuenta con una contraseña inicial y entrégasela al entrenador. Después podrás asignarle equipos.
      </p>
      <CreateCoachForm />
      <LinkButton href="/admin/entrenadores" tone="outline" label="Volver" />
    </>
  );
}
