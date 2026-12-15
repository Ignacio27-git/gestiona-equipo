import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { correctionLabel } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/correction-label";
import type { CorrectionEntry } from "@/application/match/live-view";

type CorrectionListProps = {
  /** Correctable events in canonical order, voided ones included. */
  entries: readonly CorrectionEntry[];
  /** A failed save is pending: nothing new is recorded meanwhile. */
  disabled: boolean;
  /** Voids the given event: the event itself («Anular») or the void that cancelled it («Recuperar»). One per action. */
  onVoid: (eventId: string) => void;
};

/**
 * Goals and substitutions of the match with «Anular» (void) and, once voided, «Recuperar» (restore). A voided line
 * stays visible, struck through and labelled «Anulado» in words, so the state never rests on style alone.
 */
export function CorrectionList({ entries, disabled, onVoid }: CorrectionListProps) {
  if (entries.length === 0) return <p className="type-body text-ink-2">Todavía no hay goles ni cambios que corregir.</p>;

  return (
    <ul aria-label="Goles y cambios" className="flex flex-col gap-2">
      {entries.map((entry) => {
        const label = correctionLabel(entry);
        const restore = entry.voided && entry.voidTargetId !== null;
        return (
          <li key={entry.eventId} className="flex items-center justify-between gap-3 rounded-md border-2 border-line-strong bg-board px-3 py-2">
            <p className="type-body min-w-0 [overflow-wrap:anywhere]">
              <span data-description className={entry.voided ? "line-through" : undefined}>
                {label}
              </span>
              {entry.voided ? <span className="type-label ml-2 border-l-4 border-line-strong pl-2 font-bold">Anulado</span> : null}
            </p>
            {/* shrink-0: a long description must wrap, never squeeze the button (its label was clipped at 360px) */}
            {restore ? (
              <div className="shrink-0"><ActionButton tone="outline" label="Recuperar" ariaLabel={`Recuperar: ${label}`} hug disabled={disabled} onPress={() => onVoid(entry.voidTargetId as string)} /></div>
            ) : entry.voided ? null : (
              <div className="shrink-0"><ActionButton tone="magnet" label="Anular" ariaLabel={`Anular: ${label}`} hug disabled={disabled} onPress={() => onVoid(entry.eventId)} /></div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
