import type { Metadata } from "next";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage } from "@/app/equipos/[teamId]/_messages";
import { ArchivedMatch } from "@/app/equipos/[teamId]/partidos/_components/ArchivedMatch";
import { MatchForm } from "@/app/equipos/[teamId]/partidos/_components/MatchForm";
import { matchFor } from "@/composition";

export const metadata: Metadata = { title: "Partido · Gestiona Equipo" };

export default async function MatchPage({ params, searchParams }: PageProps<"/equipos/[teamId]/partidos/[matchId]">) {
  const [{ teamId, matchId }, { error }] = await Promise.all([params, searchParams]);
  const loaded = exitIfRefused(await matchFor({ teamId, matchId }));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { team, match, archived } = loaded.value;
  const kitName = [...team.kits, ...team.archivedKits].find((kit) => kit.id === match.kitId)?.name ?? null;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline break-words">{match.opponent}</h1>
        <p className="type-body text-ink-2">{team.name}</p>
      </header>
      <FormMessage error={errorForCode(error)} />
      {archived ? <ArchivedMatch teamId={team.id} match={match} kitName={kitName} /> : <MatchForm team={team} match={match} />}
      {archived ? null : <LinkButton href={`/equipos/${team.id}/partidos/${match.id}/directo`} tone="primary" label="Alineación y directo" />}
      <LinkButton href={`/equipos/${team.id}/partidos`} tone="outline" label="Volver a los partidos" />
    </>
  );
}
