import { Icon } from "@/app/_components/icon/Icon";

type PlacementBarProps = {
  name: string;
  /** Offered for a pitch player only: a bench player is already there. */
  onBench?: () => void;
  onAbsent: () => void;
  onCancel: () => void;
};

/**
 * Tap alternative to dragging a selected pitch or bench player to a list. It confirms nothing: every button moves the
 * player at once, and «Guardar alineación» stays the only step that records the lineup.
 */
export function PlacementBar({ name, onBench, onAbsent, onCancel }: PlacementBarProps) {
  return (
    <div role="group" aria-label={`Colocar a ${name}`} className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
      <p className="type-body font-bold">{name}</p>
      <div className="grid grid-cols-2 gap-2">
        {onBench ? (
          <button type="button" className="action type-action min-h-16" data-tone="outline" onClick={onBench}>
            Al banquillo
          </button>
        ) : null}
        <button type="button" className="action type-action min-h-16" data-tone="outline" onClick={onAbsent}>
          No viene
        </button>
        <button type="button" className={onBench ? "action type-action col-span-2 min-h-16" : "action type-action min-h-16"} data-tone="outline" onClick={onCancel}>
          <Icon name="x" />
          <span>Cancelar</span>
        </button>
      </div>
    </div>
  );
}
