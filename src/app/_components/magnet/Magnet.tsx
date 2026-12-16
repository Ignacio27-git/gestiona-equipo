import { DeltaBadge } from "@/app/_components/delta-badge/DeltaBadge";

/** «out» is the lineup editor's «No viene» list; only the editor renders it. */
type Place = "pitch" | "bench" | "out";

const PLACE_LABEL: Record<Place, string> = { pitch: "en el campo", bench: "en el banquillo", out: "no viene" };

type MagnetProps = {
  place: Place;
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
  /** Extra word for the spoken label only, e.g. «invitado». */
  note?: string;
  selected?: boolean;
  /** Before kickoff nothing has been played: no minutes, no delta badge, and neither in the spoken label. */
  bare?: boolean;
  /** Crowded pitch (F11): the stylesheet shrinks the magnet to a 44 px disc while the pitch is narrow. */
  dense?: boolean;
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
export function Magnet({ place, playerId, number, name, minutes, delta, owed, goalkeeper, note, selected, bare, dense, candidate, onPress }: MagnetProps) {
  const label = [
    name,
    number === null ? "sin dorsal" : `dorsal ${number}`,
    ...(bare ? [] : [`${minutes} minutos`, describeDelta(delta)]),
    ...(owed && !bare ? ["necesita minutos"] : []),
    ...(goalkeeper ? ["portero"] : []),
    ...(note ? [note] : []),
    PLACE_LABEL[place],
  ].join(", ");

  return (
    <button
      type="button"
      className="magnet"
      data-place={place}
      data-player-id={playerId}
      data-owed={owed ? "" : undefined}
      data-gk={goalkeeper ? "" : undefined}
      data-density={dense ? "dense" : undefined}
      data-candidate={candidate ? "" : undefined}
      aria-pressed={Boolean(selected)}
      aria-label={label}
      onClick={onPress}
    >
      <span className="magnet-disc">
        <span className="type-magnet-number">{number ?? "–"}</span>
        {bare ? null : <span className="magnet-minutes type-magnet-minutes">{`${minutes}'`}</span>}
      </span>
      <span className="magnet-name type-name">{name}</span>
      {goalkeeper ? <span className="magnet-pt">PT</span> : null}
      {bare ? null : (
        <span className="magnet-delta">
          <DeltaBadge delta={delta} owed={owed} />
        </span>
      )}
    </button>
  );
}
