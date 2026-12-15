"use client";

import { useReducer, useState } from "react";

import { FormationPitch, type PitchPlayer } from "@/app/_components/formation/FormationPitch";
import { FormationSelect } from "@/app/_components/formation/FormationSelect";
import {
  activeBar,
  anchorOf,
  IDLE,
  pitchSelection,
  selectionView,
  type Pick,
} from "@/app/_components/formation/pitch-selection";
import { SwapBar } from "@/app/_components/formation/SwapBar";
import { Magnet } from "@/app/_components/magnet/Magnet";
import { useMagnetDrag } from "@/app/_components/magnet/use-magnet-drag";
import { SubstitutionBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SubstitutionBar";
import { FORMATION_BENCH, FORMATION_PITCH } from "@/app/muestrario/_fixtures";
import { defaultFormationFor, formationsFor } from "@/application/team/presentation";
import type { FormationId } from "@/domain/formation";

const FORMATS = [7, 8, 11] as const;
type Format = (typeof FORMATS)[number];

type Placed = { player: PitchPlayer; slot: number };

const toPitchPlayer = (player: (typeof FORMATION_PITCH)[number]): PitchPlayer => ({ ...player });

/** Anchor the focus back on a magnet after a draft is cancelled (S6.3). */
function focusMagnet(playerId: string | null) {
  if (playerId) document.querySelector<HTMLElement>(`[data-player-id="${playerId}"]`)?.focus();
}

/**
 * Interactive sample of the formation pitch with local state only: the same wiring 2.3 and 2.4 will use (reducer,
 * drag with a pitch-wide rule, one confirm bar at a time). Changing the formation re-slots the players by slot
 * index; this remap is demo-only.
 */
export function FormationDemo() {
  const [format, setFormat] = useState<Format>(7);
  const [formationId, setFormationId] = useState<FormationId>(() => defaultFormationFor(7)?.id ?? "");
  const [placed, setPlaced] = useState<Placed[]>(() => FORMATION_PITCH.map((p, slot) => ({ player: toPitchPlayer(p), slot })));
  const [bench, setBench] = useState<PitchPlayer[]>(() => FORMATION_BENCH.map(toPitchPlayer));
  const [selection, dispatch] = useReducer(pitchSelection, IDLE);

  const formation = formationsFor(format).find((candidate) => candidate.id === formationId) ?? defaultFormationFor(format);
  const { containerProps, draggingId } = useMagnetDrag({
    onDrop: (from, onto) => dispatch({ type: "drop", from, onto }),
    accepts: (from, onto) => from.playerId !== onto.playerId,
  });

  if (!formation) return null;

  const visible = placed.filter((entry) => entry.slot < format);
  const onPitch = new Set(visible.map((entry) => entry.player.id));
  const view = selectionView(selection, onPitch);
  const bar = activeBar(selection);
  const nameOf = (id: string) => [...placed.map((entry) => entry.player), ...bench].find((p) => p.id === id)?.name ?? id;

  const cancel = () => {
    const anchor = anchorOf(selection);
    dispatch({ type: "cancel" });
    focusMagnet(anchor);
  };
  const press = (pick: Pick) => dispatch({ type: "tap", pick });

  const chooseFormat = (next: Format) => {
    setFormat(next);
    setFormationId(defaultFormationFor(next)?.id ?? "");
    dispatch({ type: "cancel" });
  };

  const confirmSwap = (first: string, second: string) => {
    setPlaced((current) => {
      const a = current.find((entry) => entry.player.id === first);
      const b = current.find((entry) => entry.player.id === second);
      if (!a || !b) return current;
      return current.map((entry) => {
        if (entry === a) return { ...entry, slot: b.slot };
        if (entry === b) return { ...entry, slot: a.slot };
        return entry;
      });
    });
    dispatch({ type: "cancel" });
  };

  const confirmSubstitution = (out: string, incoming: string) => {
    const leaving = placed.find((entry) => entry.player.id === out);
    const entering = bench.find((p) => p.id === incoming);
    if (leaving && entering) {
      setPlaced(placed.map((entry) => (entry === leaving ? { player: entering, slot: entry.slot } : entry)));
      setBench(bench.map((p) => (p.id === incoming ? leaving.player : p)));
    }
    dispatch({ type: "cancel" });
  };

  return (
    <div
      {...containerProps}
      className="flex max-w-[560px] flex-col gap-4"
      onKeyDown={(event) => {
        if (event.key === "Escape") cancel();
      }}
    >
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Formato">
        {FORMATS.map((count) => (
          <button
            key={count}
            type="button"
            className="action type-action min-h-16"
            data-tone="outline"
            aria-pressed={format === count}
            onClick={() => chooseFormat(count)}
          >
            {`Fútbol ${count}`}
          </button>
        ))}
      </div>
      <FormationSelect
        playersOnField={format}
        value={formation.id}
        onChange={(id) => {
          setFormationId(id);
          dispatch({ type: "cancel" });
        }}
      />
      <FormationPitch
        formation={formation}
        label="Jugadores en el campo"
        occupants={visible.map((entry) => ({ slotId: formation.slots[entry.slot]?.id ?? "", player: entry.player }))}
        selected={view.selected}
        candidates={view.candidates}
        draggingId={draggingId}
        onPress={(id) => press({ place: "pitch", playerId: id })}
      />
      <div className="rounded-md bg-board-2 px-1 py-2">
        <h3 className="type-title mb-3 px-2 text-[15px]">Banquillo</h3>
        <ul aria-label="Jugadores en el banquillo" className="flex justify-between px-0.5 pt-2">
          {bench.map((p) => (
            <li key={p.id}>
              <Magnet
                place="bench"
                playerId={p.id}
                number={p.number}
                name={p.name}
                minutes={p.minutes}
                delta={p.delta}
                owed={p.owed}
                goalkeeper={p.goalkeeper}
                selected={view.selected.has(p.id)}
                onPress={() => press({ place: "bench", playerId: p.id })}
              />
            </li>
          ))}
        </ul>
      </div>
      {selection.kind === "swap" && bar === "swap" ? (
        <SwapBar
          firstName={nameOf(selection.first)}
          secondName={nameOf(selection.second)}
          onConfirm={() => confirmSwap(selection.first, selection.second)}
          onCancel={cancel}
        />
      ) : null}
      {selection.kind === "substitution" && bar === "substitution" ? (
        <SubstitutionBar
          outName={nameOf(selection.out)}
          inName={nameOf(selection.in)}
          warnings={[]}
          disabled={false}
          onConfirm={() => confirmSubstitution(selection.out, selection.in)}
          onCancel={cancel}
        />
      ) : null}
    </div>
  );
}
