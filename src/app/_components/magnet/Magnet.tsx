import { DeltaBadge } from "@/app/_components/delta-badge/DeltaBadge";

type MagnetProps = {
  place: "pitch" | "bench";
  /** Shirt number of the match's kit; null when the player has none (shown as a dash). */
  number: number | null;
  /** Lets a pointer drag find the magnet under the pointer (`data-player-id`). */
  playerId?: string;
  name: string;
  /** Whole minutes played. */
  minutes: number;
  /** Whole minutes versus the fair share. */
  delta: number;
  owed: boolean;
  goalkeeper: boolean;
  selected?: boolean;
  /** Dense variant for crowded pitches (F11): smaller disc, still at least 44 px. */
  compact?: boolean;
  /** Possible swap partner while another pitch magnet is selected (pulses; motion only). */
  candidate?: boolean;
  onPress?: () => void;
};

function describeDelta(delta: number): string {
  if (delta < 0) return `le faltan ${Math.abs(delta)}`;
  if (delta > 0) return `lleva ${delta} de más`;
  return "en su reparto";
}

/** Player magnet. The ring colour is a supporting cue: the dorsal, the label and the «PT» mark carry the role. */
export function Magnet({ place, playerId, number, name, minutes, delta, owed, goalkeeper, selected, compact, candidate, onPress }: MagnetProps) {
  const label = [
    name,
    number === null ? "sin dorsal" : `dorsal ${number}`,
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
      data-player-id={playerId}
      data-owed={owed ? "" : undefined}
      data-gk={goalkeeper ? "" : undefined}
      data-density={compact ? "compact" : undefined}
      data-candidate={candidate ? "" : undefined}
      aria-pressed={Boolean(selected)}
      aria-label={label}
      onClick={onPress}
    >
      <span className="magnet-disc">
        <span className="type-magnet-number">{number ?? "–"}</span>
        <span className={compact ? "type-magnet-minutes-compact" : "type-magnet-minutes"}>{`${minutes}'`}</span>
      </span>
      <span className={`magnet-name ${compact ? "type-name-compact" : "type-name"}`}>{name}</span>
      {goalkeeper ? <span className="magnet-pt">PT</span> : null}
      <span className="magnet-delta">
        <DeltaBadge delta={delta} owed={owed} />
      </span>
    </button>
  );
}
