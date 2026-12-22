import type { Metadata } from "next";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { exitIfRefused } from "@/app/equipos/[teamId]/_guard";
import { failureMessage } from "@/app/equipos/[teamId]/_messages";
import { SeasonStatsTable } from "@/app/equipos/[teamId]/estadisticas/_components/SeasonStatsTable";
import { readStatsSortPreference } from "@/app/equipos/[teamId]/estadisticas/_lib/sort-preference";
import { teamSeasonStatsFor } from "@/composition";

export const metadata: Metadata = { title: "Estadísticas · Gestiona Equipo" };

/** What the coach reads when a match could not be projected; its minutes and goals are left out of every total. */
function skippedNotice(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? "1 partido no se ha podido contar." : `${count} partidos no se han podido contar.`;
}

/**
 * The season table of one team, derived on every request from the events of its finished matches. The order comes from
 * `?orden=` first, then from the cookie of this device; an unknown value is the manual order, never an error.
 */
export default async function SeasonStatsPage({ params, searchParams }: PageProps<"/equipos/[teamId]/estadisticas">) {
  const [{ teamId }, { orden }] = await Promise.all([params, searchParams]);
  const sort = await readStatsSortPreference(orden);
  const loaded = exitIfRefused(await teamSeasonStatsFor({ teamId, sort }));
  if (!loaded.ok) {
    return (
      <>
        <FormMessage error={failureMessage(loaded.error)} />
        <LinkButton href={`/equipos/${teamId}`} tone="outline" label="Volver al equipo" />
      </>
    );
  }
  const { team, rows, countedMatches, skippedMatches } = loaded.value;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">Estadísticas</h1>
        <p className="type-body break-words text-ink-2">{team.name}</p>
        <p className="type-body text-ink-2">Partidos terminados: {countedMatches}</p>
      </header>
      <FormMessage notice={skippedNotice(skippedMatches)} />

      <SeasonStatsTable teamId={team.id} rows={rows} sort={loaded.value.sort} empty={countedMatches === 0} />

      <LinkButton href={`/equipos/${team.id}`} tone="outline" label="Volver al equipo" />
    </>
  );
}
