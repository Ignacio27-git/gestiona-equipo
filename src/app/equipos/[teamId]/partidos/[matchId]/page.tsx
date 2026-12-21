import type { Metadata } from "next";

import { OfflineWarmup } from "@/app/_pwa/OfflineWarmup";
import { PendingUploadNotice } from "@/app/_pwa/PendingUploadNotice";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage } from "@/app/equipos/[teamId]/_messages";
import { ReportButton } from "@/app/equipos/[teamId]/partidos/[matchId]/_components/ReportButton";
import { ArchivedMatch } from "@/app/equipos/[teamId]/partidos/_components/ArchivedMatch";
import { MatchForm } from "@/app/equipos/[teamId]/partidos/_components/MatchForm";
import { matchFor, matchReportFor } from "@/composition";

export const metadata: Metadata = { title: "Partido · Gestiona Equipo" };

export default async function MatchPage({ params, searchParams }: PageProps<"/equipos/[teamId]/partidos/[matchId]">) {
  const [{ teamId, matchId }, { error }] = await Promise.all([params, searchParams]);
  const [matchResult, reportResult] = await Promise.all([matchFor({ teamId, matchId }), matchReportFor({ teamId, matchId })]);
  const loaded = exitIfRefused(matchResult);
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { team, match, archived } = loaded.value;
  // The report belongs to a match that was played to the end, archived or not; any other case (or a failure) shows none.
  const report = reportResult.ok && reportResult.value.kind === "ready" ? reportResult.value.report : null;
  const kitName = [...team.kits, ...team.archivedKits].find((kit) => kit.id === match.kitId)?.name ?? null;

  return (
    <>
      <OfflineWarmup />
      <header className="flex flex-col gap-1">
        <h1 className="type-headline break-words">{match.opponent}</h1>
        <p className="type-body text-ink-2">{team.name}</p>
      </header>
      <PendingUploadNotice matchId={matchId} />
      {report === null ? null : (
        <section aria-labelledby="report-heading" className="flex flex-col gap-2">
          <h2 id="report-heading" className="type-label">
            Informe de minutos
          </h2>
          <p className="type-body break-words">{report.scoreLine}</p>
          <ReportButton report={report} />
        </section>
      )}
      <FormMessage error={errorForCode(error)} />
      {archived ? <ArchivedMatch teamId={team.id} match={match} kitName={kitName} /> : <MatchForm team={team} match={match} />}
      {archived ? null : <LinkButton href={`/equipos/${team.id}/partidos/${match.id}/directo`} tone="primary" label="Alineación y directo" />}
      <LinkButton href={`/equipos/${team.id}/partidos`} tone="outline" label="Volver a los partidos" />
    </>
  );
}
