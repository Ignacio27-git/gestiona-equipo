import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { OfflineWarmup } from "@/app/_pwa/OfflineWarmup";
import { PendingUploadNotice } from "@/app/_pwa/PendingUploadNotice";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { errorForCode, failureMessage, noticeForCode } from "@/app/equipos/[teamId]/_messages";
import { GuestForm } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/GuestForm";
import { LineupEditor } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/LineupEditor";
import { liveRoster } from "@/application/match/live-view";
import { liveMatchFor } from "@/composition";

export const metadata: Metadata = { title: "Alineación · Gestiona Equipo" };

/**
 * Lineup screen of a match (before kickoff): the call-up on a pitch with its formation, and the guests of this match. Once a
 * period has started the call-up and the guests are fixed, so the visitor goes to the live console (R4.19).
 */
export default async function LineupPage({
  params,
  searchParams,
}: PageProps<"/equipos/[teamId]/partidos/[matchId]/alineacion">) {
  const [{ teamId, matchId }, { error, aviso }] = await Promise.all([params, searchParams]);
  const loaded = exitIfRefused(await liveMatchFor({ teamId, matchId }));
  if (!loaded.ok) return <FormMessage error={failureMessage(loaded.error)} />;
  const { match, log, players, archivedPlayers, guests } = loaded.value;

  const base = `/equipos/${teamId}/partidos/${matchId}`;
  if (log.some((event) => event.type === "period-started")) redirect(`${base}/directo`);

  const stored = log.findLast((event) => event.type === "lineup-set");
  const initial =
    stored?.type === "lineup-set"
      ? {
          starters: stored.starters,
          bench: stored.bench,
          ...(stored.formationId !== undefined && stored.slots ? { formationId: stored.formationId, slots: stored.slots } : {}),
        }
      : null;
  // Archived players are not offered, except those already in the stored lineup, so saving again does not drop them.
  const kept = new Set([...(initial?.starters ?? []), ...(initial?.bench ?? [])]);
  const guestIds = new Set(guests.map((guest) => guest.id));
  const positions = new Map([...players, ...archivedPlayers].map((player) => [player.id, player.position]));
  const candidates = liveRoster({
    kitId: match.kitId,
    players,
    archivedPlayers: archivedPlayers.filter((player) => kept.has(player.id)),
    guests,
  }).map((entry) => {
    const position = positions.get(entry.id);
    return { id: entry.id, name: entry.name, number: entry.number, guest: guestIds.has(entry.id), ...(position ? { position } : {}) };
  });

  return (
    <>
      <OfflineWarmup />
      <header className="flex flex-col gap-1">
        <h1 className="type-headline break-words">Alineación · {match.opponent}</h1>
      </header>
      <PendingUploadNotice matchId={matchId} />
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />
      <section aria-labelledby="squad-heading" className="flex flex-col gap-2">
        <h2 id="squad-heading" className="type-label">Convocatoria</h2>
        <LineupEditor teamId={teamId} matchId={matchId} format={match.format} candidates={candidates} initial={initial} />
      </section>
      <section aria-labelledby="guests-heading" className="flex flex-col gap-2">
        <h2 id="guests-heading" className="type-label">Añadir un invitado</h2>
        <GuestForm teamId={teamId} matchId={matchId} />
      </section>
      {initial ? <LinkButton href={`${base}/directo`} tone="primary" label="Ir al partido en directo" /> : null}
      <LinkButton href={`/equipos/${teamId}/partidos`} tone="outline" label="Volver a los partidos" />
    </>
  );
}
