import { DeltaBadge } from "@/app/_components/delta-badge/DeltaBadge";

type MagnetProps = {
  place: "pitch" | "bench";
  number: number;
  name: string;
  /** Whole minutes played. */
  minutes: number;
  /** Whole minutes versus the fair share. */
  delta: number;
  owed: boolean;
  goalkeeper: boolean;
  selected?: boolean;
  onPress?: () => void;
};

function describeDelta(delta: number): string {
  if (delta < 0) return `le faltan ${Math.abs(delta)}`;
  if (delta > 0) return `lleva ${delta} de más`;
  return "en su reparto";
}

/** Player magnet. The ring colour is a supporting cue: the dorsal, the label and the «PT» mark carry the role. */
export function Magnet({ place, number, name, minutes, delta, owed, goalkeeper, selected, onPress }: MagnetProps) {
  const label = [
    name,
    `dorsal ${number}`,
    `${minutes} minutos`,
    describeDelta(delta),
    ...(owed ? ["necesita minutos"] : []),
    ...(goalkeeper ? ["portero"] : []),
    place === "pitch" ? "en el campo" : "en el banquillo",
  ].join(", ");

  return (
    <button
      type="button"
      className="magnet"
      data-place={place}
      data-owed={owed ? "" : undefined}
      data-gk={goalkeeper ? "" : undefined}
      aria-pressed={Boolean(selected)}
      aria-label={label}
      onClick={onPress}
    >
      <span className="magnet-disc">
        <span className="type-magnet-number">{number}</span>
        <span className="type-magnet-minutes">{`${minutes}'`}</span>
      </span>
      <span className="magnet-name type-name">{name}</span>
      {goalkeeper ? <span className="magnet-pt">PT</span> : null}
      <span className="magnet-delta">
        <DeltaBadge delta={delta} owed={owed} />
      </span>
    </button>
  );
}
