import { LinkButton } from "@/app/_components/link-button/LinkButton";

/**
 * A legacy team created before kits existed has none (SMU-6): nothing is invented for it, the page asks
 * for the first one instead. `teamId` adds a way to the kits form for pages other than the one that has it.
 */
export function NoKitsPrompt({ teamId }: { teamId?: string }) {
  return (
    <section className="flex flex-col gap-3 border-l-4 border-line-strong bg-board-2 px-4 py-3">
      <div className="flex flex-col gap-1">
        <h2 className="type-title">Este equipo todavía no tiene equipaciones</h2>
        <p className="type-body text-ink-2">Añade la primera para poder asignar dorsales a la plantilla.</p>
      </div>
      {teamId === undefined ? null : <LinkButton href={`/equipos/${teamId}#equipaciones`} tone="primary" label="Añadir equipación" />}
    </section>
  );
}
