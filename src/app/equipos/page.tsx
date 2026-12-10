import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import { logoutAction } from "@/app/entrar/actions";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { TeamList } from "@/app/equipos/_components/TeamList";
import { myTeams } from "@/composition";

export const metadata: Metadata = { title: "Mis equipos · Gestiona Equipo" };

export default async function MyTeamsPage() {
  const result = await myTeams();
  // The proxy already redirects optimistically; this is the real check (AS-4).
  if (!result.ok) redirect(SESSION_EXPIRED_LOGIN);

  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-6 px-4 py-8">
      <h1 className="type-headline">Mis equipos</h1>
      <TeamList teams={result.value} />
      <form action={logoutAction} className="mt-auto grid">
        <ActionButton tone="outline" label="Salir" submit />
      </form>
    </main>
  );
}
