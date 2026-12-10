import { setSortAction } from "@/app/equipos/[teamId]/plantilla/actions";
import { sortCode } from "@/app/equipos/[teamId]/plantilla/_lib/sort-preference";
import { SORT_MODES, type SortMode } from "@/application/team/presentation";

const SORT_LABELS: Record<SortMode, string> = {
  manual: "Manual",
  position: "Portero primero",
  "position-desc": "Delantero primero",
  number: "Dorsal",
};

type SortControlProps = {
  teamId: string;
  sort: SortMode;
  kits: readonly { id: string; name: string }[];
  /** The kit whose numbers the list shows and sorts by. */
  kitId: string | undefined;
};

/**
 * Order of the squad as two small forms: pressing a button stores the choice on this device and reloads
 * the list. With several kits a second group picks the kit the numbers come from. Works without JavaScript.
 */
export function SortControl({ teamId, sort, kits, kitId }: SortControlProps) {
  return (
    <div className="flex flex-col gap-4">
      <form action={setSortAction}>
        <input type="hidden" name="teamId" value={teamId} />
        {kitId === undefined ? null : <input type="hidden" name="equipacion" value={kitId} />}
        <div role="group" aria-label="Ordenar plantilla" className="grid grid-cols-2 gap-2">
          {SORT_MODES.map((mode) => (
            <button
              key={mode}
              type="submit"
              name="orden"
              value={sortCode(mode)}
              aria-pressed={mode === sort}
              className="action type-action min-h-14 px-2 text-center"
              data-tone="outline"
            >
              <span>{SORT_LABELS[mode]}</span>
            </button>
          ))}
        </div>
      </form>
      {kits.length < 2 ? null : (
        <form action={setSortAction}>
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="orden" value={sortCode(sort)} />
          <div role="group" aria-label="Dorsales de la equipación" className="grid grid-cols-2 gap-2">
            {kits.map((kit) => (
              <button
                key={kit.id}
                type="submit"
                name="equipacion"
                value={kit.id}
                aria-pressed={kit.id === kitId}
                className="action type-action min-h-14 px-2 text-center"
                data-tone="outline"
              >
                <span className="break-words">{kit.name}</span>
              </button>
            ))}
          </div>
        </form>
      )}
    </div>
  );
}
