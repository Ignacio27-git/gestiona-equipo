import { addKitAction, archiveKitAction, renameKitAction, restoreKitAction } from "@/app/equipos/[teamId]/actions";
import { NoKitsPrompt } from "@/app/equipos/[teamId]/_components/NoKitsPrompt";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { TextField } from "@/app/_components/text-field/TextField";
import type { TeamDetails } from "@/application/team/ports";

type KitListProps = {
  teamId: string;
  kits: TeamDetails["kits"];
  archivedKits: TeamDetails["archivedKits"];
  /** The kit the URL asks to confirm archiving for; ignored unless it is one of the active kits. */
  confirmKitId?: string;
};

type Kit = TeamDetails["kits"][number];

function ArchiveConfirmation({ teamId, kit }: { teamId: string; kit: Kit }) {
  return (
    <div role="group" aria-label="Confirmar archivo" className="flex flex-col gap-3 border-l-4 border-magnet bg-board-2 px-3 py-3">
      <p className="type-body">
        {`¿Archivar «${kit.name}»? Dejará de salir en la plantilla y podrás recuperarla desde Archivados.`}
      </p>
      <form action={archiveKitAction} className="grid grid-cols-2 gap-2">
        <input type="hidden" name="teamId" value={teamId} />
        <input type="hidden" name="kitId" value={kit.id} />
        <ActionButton tone="magnet" label="Archivar equipación" submit />
        <LinkButton href={`/equipos/${teamId}`} tone="outline" label="Cancelar" />
      </form>
    </div>
  );
}

/**
 * The team's kits: rename, archive (with a confirmation step held in the URL, so it works without
 * JavaScript) and add. The last active kit cannot be archived (D-32).
 */
export function KitList({ teamId, kits, archivedKits, confirmKitId }: KitListProps) {
  const canArchive = kits.length > 1;
  return (
    <div id="equipaciones" className="flex flex-col gap-4">
      {kits.length === 0 ? (
        <NoKitsPrompt />
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="type-title">Equipaciones</h2>
          <ul aria-label="Equipaciones" className="flex flex-col gap-3">
            {kits.map((kit) => (
              <li key={kit.id} className="flex flex-col gap-3 rounded-lg border-2 border-ink bg-board p-4">
                <form action={renameKitAction} className="flex flex-col gap-3">
                  <input type="hidden" name="teamId" value={teamId} />
                  <input type="hidden" name="kitId" value={kit.id} />
                  <TextField label={`Renombrar equipación «${kit.name}»`} name="name" autoComplete="off" required defaultValue={kit.name} />
                  <div className="grid grid-cols-2 gap-2">
                    <ActionButton tone="outline" label="Guardar nombre" submit />
                    {canArchive && confirmKitId !== kit.id ? (
                      <LinkButton href={`/equipos/${teamId}?confirmar=archivar&equipacion=${kit.id}`} tone="outline" label="Archivar" />
                    ) : null}
                  </div>
                </form>
                {!canArchive ? <p className="type-body text-ink-2">Es la única equipación activa: no se puede archivar.</p> : null}
                {canArchive && confirmKitId === kit.id ? <ArchiveConfirmation teamId={teamId} kit={kit} /> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      <form action={addKitAction} className="flex flex-col gap-3">
        <input type="hidden" name="teamId" value={teamId} />
        <TextField label="Nueva equipación" name="name" autoComplete="off" required />
        <ActionButton tone="primary" label="Añadir equipación" submit />
      </form>

      {archivedKits.length === 0 ? null : (
        <section className="flex flex-col gap-3">
          <h2 className="type-title">Archivados</h2>
          <ul aria-label="Equipaciones archivadas" className="flex flex-col gap-3">
            {archivedKits.map((kit) => (
              <li key={kit.id} className="flex items-center justify-between gap-3 rounded-lg border-2 border-line-strong bg-board px-4 py-2">
                <span className="type-team min-w-0 break-words">{kit.name}</span>
                <form action={restoreKitAction}>
                  <input type="hidden" name="teamId" value={teamId} />
                  <input type="hidden" name="kitId" value={kit.id} />
                  <ActionButton tone="outline" label="Recuperar" submit hug />
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
