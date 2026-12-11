import { formatDelta } from "@/app/_components/delta-badge/DeltaBadge";

type PlayerRowProps = {
  /** Shirt number; null shows a dash. */
  number: number | null;
  name: string;
  place: "pitch" | "bench";
  /** Whole minutes played. */
  minutes: number;
  /** Whole minutes versus the fair share. */
  delta: number;
  owed: boolean;
  goalkeeper?: boolean;
};

/** One row of the minutes table; the owed state is text plus a dashed outline, never colour alone. */
export function PlayerRow({ number, name, place, minutes, delta, owed, goalkeeper = false }: PlayerRowProps) {
  const deltaTone = owed ? "rounded-badge bg-marker px-[5px] py-px text-on-marker outline-2 outline-offset-2 outline-ink outline-dashed" : "";

  return (
    <tr className="h-11 border-b border-line" data-owed={owed ? "" : undefined}>
      <td className="type-magnet-number w-9 px-1 text-right [--magnet-number-size:19px]">{number ?? "–"}</td>
      <td className="type-body max-w-0 w-full px-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate">{name}</span>
          {goalkeeper ? <span className="type-label shrink-0">PT</span> : null}
        </div>
        <span className="type-label block text-ink-2">{place === "pitch" ? "Campo" : "Banquillo"}</span>
        {owed ? <span className="sr-only">necesita minutos</span> : null}
      </td>
      <td className="w-12 px-1 text-right text-lg font-extrabold">{`${minutes}'`}</td>
      <td className="w-11 px-1 text-right font-bold">
        <span className={deltaTone}>{formatDelta(delta)}</span>
      </td>
    </tr>
  );
}
