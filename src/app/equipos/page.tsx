import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import { logoutAction } from "@/app/entrar/actions";
import { LogoutButton } from "@/app/equipos/_components/LogoutButton";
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
      <TeamList teams={result.value.teams} />
      {/* Account actions sit together at the bottom, apart from the team cards they would otherwise look like. */}
      <div data-account-actions="" className="mt-auto grid gap-3">
        {result.value.isClubAdmin && <LinkButton href="/admin/equipos" tone="outline" label="Administración" />}
        <LogoutButton action={logoutAction} />
      </div>
    </main>
  );
}
