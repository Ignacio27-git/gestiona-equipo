import { orphanLabel } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/orphan-label";
import type { OrphanRecord } from "@/application/match/local-log";

type OrphanedEventsProps = {
  orphans: readonly OrphanRecord[];
  nameOf: (playerId: string) => string;
};

/**
 * The events this device recorded under a claim it lost (MRC-5, PD-7): read-only, outside the minutes and the score,
 * never uploaded. Nothing here can be tapped: the only thing that deletes them is signing in again (/entrar).
 */
export function OrphanedEvents({ orphans, nameOf }: OrphanedEventsProps) {
  if (orphans.length === 0) return null;
  const notice =
    orphans.length === 1
      ? "1 evento de este dispositivo no se ha subido porque otro dispositivo lleva el partido"
      : `${orphans.length} eventos de este dispositivo no se han subido porque otro dispositivo lleva el partido`;
  return (
    <section aria-labelledby="orphans-heading" className="flex flex-col gap-2 border-l-4 border-line-strong bg-board-2 px-3 py-2">
      <h2 id="orphans-heading" className="type-label">
        {`Eventos no subidos (${orphans.length})`}
      </h2>
      <p className="type-body">{notice}</p>
      <ul className="flex flex-col gap-1">
        {orphans.map((orphan) => (
          <li key={orphan.eventId} className="type-body">
            {orphanLabel(orphan.event, nameOf)}
          </li>
        ))}
      </ul>
    </section>
  );
}
