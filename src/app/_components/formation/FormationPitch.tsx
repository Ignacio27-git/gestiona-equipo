import { Magnet } from "@/app/_components/magnet/Magnet";
import { narrowLayout, narrowStyle, pitchDensity, roleLabel, roleName, slotStyle } from "@/app/_components/formation/pitch-layout";
import type { Formation, SlotId } from "@/domain/formation";
import type { PlayerId } from "@/domain/player";

export type PitchPlayer = {
  id: PlayerId;
  number: number | null;
  name: string;
  /** Whole minutes played. */
  minutes: number;
  /** Whole minutes versus the fair share. */
  delta: number;
  owed: boolean;
  goalkeeper: boolean;
};

type FormationPitchProps = {
  formation: Formation;
  /** Who stands in which slot. The DOM keeps this order, so a swap moves a magnet without remounting it. */
  occupants: readonly { slotId: SlotId; player: PitchPlayer }[];
  /** Lifted magnets (ink ring, `aria-pressed`). */
  selected: ReadonlySet<PlayerId>;
  /** Possible swap partners: they pulse while a single pitch player is lifted. */
  candidates: ReadonlySet<PlayerId>;
  /** The magnet being dragged, dimmed like in the live console. */
  draggingId?: string | null;
  /** Accessible name of the list of positions. */
  label: string;
  /** Magnets without minutes or delta (before kickoff nothing has been played). */
  bare?: boolean;
  onPress?: (id: PlayerId) => void;
  /** Opt-in: with it, empty slots are buttons (`data-free-slot`) that a tap or a drag can target. Without it they stay inert. */
  onPressSlot?: (slotId: SlotId) => void;
};

function EmptySlotText({ role }: { role: Formation["slots"][number]["role"] }) {
  return (
    <>
      <span aria-hidden="true">{roleLabel(role)}</span>
      <span className="sr-only">{`Puesto libre: ${roleName(role)}`}</span>
    </>
  );
}

const SWAP_HINT = "Toca a otro jugador del campo para intercambiarlos, o al mismo para cancelar.";
const SWAP_OR_MOVE_HINT = "Toca a otro jugador del campo para intercambiarlos, un puesto libre para moverlo o al mismo para cancelar.";

/**
 * Presentational pitch: one magnet per slot at the slot's x/y on a fixed-aspect field, regular or dense by
 * formation (a dense pitch shrinks its magnets only while it is narrow, by container query). Empty slots show their role and become press targets only with `onPressSlot`.
 * Motion is CSS only (slot transitions and the candidate pulse), so reduced motion switches it off globally.
 */
export function FormationPitch({ formation, occupants, selected, candidates, draggingId, label, bare, onPress, onPressSlot }: FormationPitchProps) {
  const dense = pitchDensity(formation) === "dense";
  const narrow = narrowLayout(formation);
  const slots = new Map(formation.slots.map((slot) => [slot.id, slot]));
  const taken = new Set(occupants.map((occupant) => occupant.slotId));

  /** Wide place for the stylesheet default, narrow place for the narrow container query; no JS resize logic. */
  const styleOf = (slot: Formation["slots"][number]) => {
    const place = narrow.get(slot.id);
    return place ? { ...slotStyle(slot), ...narrowStyle(place) } : slotStyle(slot);
  };

  return (
    <div className="formation-pitch pitch" data-density={dense ? "dense" : "regular"}>
      <ul className="formation-slots" aria-label={label}>
        {occupants.map(({ slotId, player }) => {
          const slot = slots.get(slotId);
          if (!slot) return null;
          return (
            <li
              key={player.id}
              className="formation-slot"
              data-slot={slot.id}
              data-dragging={draggingId === player.id ? "" : undefined}
              data-split={narrow.get(slot.id)?.split ? "" : undefined}
              style={styleOf(slot)}
            >
              <Magnet
                place="pitch"
                playerId={player.id}
                number={player.number}
                name={player.name}
                minutes={player.minutes}
                delta={player.delta}
                owed={player.owed}
                goalkeeper={player.goalkeeper}
                selected={selected.has(player.id)}
                candidate={candidates.has(player.id)}
                dense={dense}
                bare={bare}
                onPress={() => onPress?.(player.id)}
              />
            </li>
          );
        })}
        {formation.slots
          .filter((slot) => !taken.has(slot.id))
          .map((slot) => (
            <li key={`slot:${slot.id}`} className="formation-slot" data-slot={slot.id} data-empty="" data-split={narrow.get(slot.id)?.split ? "" : undefined} style={styleOf(slot)}>
              {onPressSlot ? (
                <button type="button" className="formation-slot-empty" data-free-slot={slot.id} onClick={() => onPressSlot(slot.id)}>
                  <EmptySlotText role={slot.role} />
                </button>
              ) : (
                <span className="formation-slot-empty">
                  <EmptySlotText role={slot.role} />
                </span>
              )}
            </li>
          ))}
      </ul>
      <p role="status" className="sr-only">
        {candidates.size > 0 ? (onPressSlot && taken.size < formation.slots.length ? SWAP_OR_MOVE_HINT : SWAP_HINT) : null}
      </p>
    </div>
  );
}
