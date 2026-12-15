import Link from "next/link";

import { movePlayerAction } from "@/app/equipos/[teamId]/plantilla/actions";
import { POSITION_LABELS } from "@/app/equipos/[teamId]/plantilla/_lib/positions";
import type { Position } from "@/application/team/presentation";

type SquadRowProps = {
  teamId: string;
  player: { id: string; name: string; position?: Position };
  /** The number in the kit the list is showing; `undefined` when the player has none there. */
  number: number | undefined;
  /** Another player of the squad wears the same number in this kit: a warning, never a block (D-32). */
  clash: boolean;
  /** Only in the manual order: which moves lead somewhere. `null` hides the controls. */
  reorder: { canMoveUp: boolean; canMoveDown: boolean } | null;
};

/**
 * One player of the squad: number, name, position and a way to edit. In the manual order the row also
 * carries Subir and Bajar, plain form buttons (no drag and no JavaScript needed) that name the player.
 */
export function SquadRow({ teamId, player, number, clash, reorder }: SquadRowProps) {
  const label = player.position === undefined ? null : POSITION_LABELS[player.position];
  return (
    <li className="flex flex-col gap-3 rounded-lg border-2 border-ink bg-board p-3">
      <div className="flex items-center gap-3">
        <span className="type-magnet-number w-16 shrink-0 text-center [--magnet-number-size:28px]">
          {number === undefined ? <span className="type-label text-ink-2">Sin dorsal</span> : number}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="type-team break-words">{player.name}</span>
          <div className="flex flex-wrap items-center gap-2">
            {label === null ? (
              <span className="type-label text-ink-2">Sin posición</span>
            ) : (
              <span className="type-label">
                {label.short}
                <span className="sr-only">{label.long}</span>
              </span>
            )}
            {clash ? <span className="type-label rounded-badge px-1.5 py-px text-ink shadow-[inset_0_0_0_1.5px_var(--ink)]">Dorsal repetido</span> : null}
          </div>
        </div>
        <Link
          href={`/equipos/${teamId}/plantilla/${player.id}`}
          aria-label={`Editar a ${player.name}`}
          className="action type-action min-h-14 min-w-16 px-3"
          data-tone="outline"
        >
          <span>Editar</span>
        </Link>
      </div>
      {reorder === null ? null : (
        <form action={movePlayerAction} className="grid grid-cols-2 gap-2">
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="playerId" value={player.id} />
          <button
            type="submit"
            name="direction"
            value="up"
            disabled={!reorder.canMoveUp}
            aria-label={`Subir a ${player.name}`}
            className="action type-action min-h-14"
            data-tone="outline"
          >
            <span>Subir</span>
          </button>
          <button
            type="submit"
            name="direction"
            value="down"
            disabled={!reorder.canMoveDown}
            aria-label={`Bajar a ${player.name}`}
            className="action type-action min-h-14"
            data-tone="outline"
          >
            <span>Bajar</span>
          </button>
        </form>
      )}
    </li>
  );
}
