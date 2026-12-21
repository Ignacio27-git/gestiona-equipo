"use client";

import { useId, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { readRecordingFence } from "@/app/_local-store/recording-fence";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { FormationPitch, type PitchPlayer } from "@/app/_components/formation/FormationPitch";
import { FormationSelect } from "@/app/_components/formation/FormationSelect";
import {
  anchorOf,
  IDLE,
  pitchSelection,
  selectionView,
  type Pick,
  type PitchSelectionAction,
} from "@/app/_components/formation/pitch-selection";
import { Magnet } from "@/app/_components/magnet/Magnet";
import { useMagnetDrag, type DropTarget, type MagnetPick } from "@/app/_components/magnet/use-magnet-drag";
import { PlacementBar } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/_components/PlacementBar";
import {
  applyDraft,
  callUpOver,
  changeFormation,
  initialBoard,
  listsOf,
  lineupKey,
  moveToSlot,
  toAbsent,
  toBench,
  toLineupBody,
  type LineupBoard,
  type StoredLineup,
} from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/_lib/lineup-board";
import { recordLiveEventAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import { findFormation } from "@/application/team/presentation";
import type { FormationId } from "@/domain/formation";
import type { MatchEvent } from "@/domain/match";
import type { Position } from "@/domain/player";
import type { MatchFormat } from "@/domain/team";

export interface LineupCandidate {
  readonly id: string;
  readonly name: string;
  readonly number: number | null;
  /** A guest of this match (not a player of the team). */
  readonly guest: boolean;
  /** The D-08 position suggestion; only used to auto-place a legacy lineup and to remap on a formation change. */
  readonly position?: Position;
}

type LineupEditorProps = {
  teamId: string;
  matchId: string;
  /** The match's frozen format (D-37): its player count is the number of slots. */
  format: MatchFormat;
  candidates: readonly LineupCandidate[];
  /** The lineup already stored, if any: the editor starts from it. */
  initial: StoredLineup | null;
};

/** Before kickoff nobody has played: the magnets carry no minutes and no delta. */
const toPitchPlayer = (candidate: LineupCandidate): PitchPlayer => ({
  id: candidate.id,
  number: candidate.number,
  name: candidate.name,
  minutes: 0,
  delta: 0,
  owed: false,
  goalkeeper: candidate.position === "GK",
});

/** Which drops the editor allows: never onto the source's own list; a «No viene» player may take an occupied slot (the occupant goes to the bench). */
function accepts(from: MagnetPick, onto: DropTarget): boolean {
  switch (onto.place) {
    case "slot":
      return true;
    case "zone":
      return onto.zone === "bench" ? from.place !== "bench" : from.place !== "out";
    case "pitch":
      return true;
    case "bench":
      return from.place === "pitch";
    case "out":
      return false;
  }
}

/**
 * Sets the call-up before kickoff on a pitch: starters stand in the slots of a formation, the others are on the bench
 * or not coming. Every move (tap or drag) applies at once; saving records one `lineup-set` event with the formation
 * and the slots (the console action refuses it once a period has started) and opens the live console. Fewer
 * starters than slots is only a notice (D-10); more is impossible by construction (D-09). A retry after a failure
 * resends the same event, and a rejected save keeps the board as it was.
 */
export function LineupEditor({ teamId, matchId, format, candidates, initial }: LineupEditorProps) {
  const router = useRouter();
  const ids = useId();
  const [board, setBoard] = useState<LineupBoard | null>(() => initialBoard(format.playersOnField, candidates, initial));
  const [selection, dispatch] = useReducer(pitchSelection, IDLE);
  /** A «No viene» player lifted by a tap: the next tap on a slot or a pitch magnet places them there. */
  const [lifted, setLifted] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<{ key: string; event: MatchEvent } | null>(null);

  const formation = board ? findFormation(board.formationId, format.playersOnField) : undefined;
  const { containerProps, draggingId } = useMagnetDrag<MagnetPick, DropTarget>({
    onDrop: (from, onto) => drop(from, onto),
    accepts,
  });

  if (!board || !formation) return <FormMessage error="No hay formaciones para este formato de partido." />;

  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const lists = listsOf(board, candidates);
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const view = selectionView(selection, new Set(lists.pitch));
  const starters = lists.pitch.length;

  const edit = (next: LineupBoard) => {
    setBoard(next);
    setLifted(null);
    dispatch({ type: "cancel" });
  };
  const cancel = () => {
    const anchor = anchorOf(selection) ?? lifted;
    setLifted(null);
    dispatch({ type: "cancel" });
    if (anchor) document.querySelector<HTMLElement>(`[data-player-id="${anchor}"]`)?.focus();
  };
  /** A pick, a pair or a drop goes through the selection reducer; a formed draft is applied at once and cleared. */
  const run = (action: PitchSelectionAction) => {
    const next = pitchSelection(selection, action);
    if (next.kind === "swap" || next.kind === "substitution" || next.kind === "move") edit(applyDraft(board, next));
    else dispatch(action);
  };
  const press = (pick: Pick) => {
    if (lifted && pick.place === "pitch") return edit(callUpOver(board, lifted, pick.playerId));
    setLifted(null);
    run({ type: "tap", pick });
  };
  const pressSlot = (slotId: string) => (lifted ? edit(moveToSlot(board, lifted, slotId)) : run({ type: "tap", pick: { place: "slot", slotId } }));
  const lift = (id: string) => {
    dispatch({ type: "cancel" });
    setLifted(lifted === id ? null : id);
  };

  function drop(from: MagnetPick, onto: DropTarget) {
    if (!board) return;
    if (onto.place === "zone") return edit(onto.zone === "bench" ? toBench(board, from.playerId) : toAbsent(board, from.playerId));
    if (from.place === "out") {
      if (onto.place === "slot") return edit(moveToSlot(board, from.playerId, onto.slotId));
      return onto.place === "pitch" ? edit(callUpOver(board, from.playerId, onto.playerId)) : undefined;
    }
    const pick = { place: from.place, playerId: from.playerId };
    if (onto.place === "slot") run({ type: "drop", from: pick, onto });
    else if (onto.place === "pitch" || onto.place === "bench") run({ type: "drop", from: pick, onto: { place: onto.place, playerId: onto.playerId } });
  }

  const selected = selection.kind === "one" ? selection.pick : null;
  const save = async () => {
    const body = toLineupBody(board, candidates, formation);
    const key = lineupKey(board, candidates, formation);
    if (attempt.current?.key !== key) {
      attempt.current = { key, event: { id: crypto.randomUUID(), at: Date.now(), type: "lineup-set", ...body } };
    }
    setSaving(true);
    setError(null);
    let result;
    try {
      // The claim token of this device, when it holds the match (PD-4): a match claimed elsewhere refuses the save.
      const fence = await readRecordingFence(matchId);
      result = await recordLiveEventAction({ teamId, matchId, event: attempt.current.event, ...(fence === null ? {} : { fence }) });
    } catch {
      result = null;
    }
    if (result?.ok) {
      router.push(`/equipos/${teamId}/partidos/${matchId}/directo`);
      return;
    }
    setSaving(false);
    setError(result?.message ?? "No se ha podido completar la operación. Inténtalo de nuevo.");
  };

  const magnetOf = (place: "bench" | "out", id: string, onPress: () => void) => {
    const candidate = byId.get(id);
    if (!candidate) return null;
    const player = toPitchPlayer(candidate);
    return (
      <Magnet
        place={place}
        playerId={id}
        number={player.number}
        name={player.name}
        minutes={0}
        delta={0}
        owed={false}
        goalkeeper={player.goalkeeper}
        bare
        note={candidate.guest ? "invitado" : undefined}
        selected={view.selected.has(id) || lifted === id}
        onPress={onPress}
      />
    );
  };

  return (
    <div
      {...containerProps}
      className="flex flex-col gap-4"
      onKeyDown={(event) => {
        if (event.key === "Escape") cancel();
      }}
    >
      <FormationSelect
        playersOnField={format.playersOnField}
        value={formation.id}
        onChange={(id: FormationId) => {
          const next = findFormation(id, format.playersOnField);
          if (next) edit(changeFormation(board, next, formation));
        }}
      />
      <FormationPitch
        formation={formation}
        label="Jugadores en el campo"
        bare
        occupants={board.slots.flatMap((slot) => {
          const candidate = byId.get(slot.playerId);
          return candidate ? [{ slotId: slot.slotId, player: toPitchPlayer(candidate) }] : [];
        })}
        selected={view.selected}
        candidates={view.candidates}
        draggingId={draggingId}
        onPress={(id) => press({ place: "pitch", playerId: id })}
        onPressSlot={pressSlot}
      />

      {selected ? (
        <PlacementBar
          name={nameOf(selected.playerId)}
          onBench={selected.place === "pitch" ? () => edit(toBench(board, selected.playerId)) : undefined}
          onAbsent={() => edit(toAbsent(board, selected.playerId))}
          onCancel={cancel}
        />
      ) : null}

      <section aria-labelledby={`${ids}-bench`} data-drop-zone="bench" className="min-h-28 rounded-md bg-board-2 px-1 py-2">
        <h3 id={`${ids}-bench`} className="type-title mb-3 px-2 text-[15px]">
          Banquillo
        </h3>
        {lists.bench.length > 0 ? (
          <ul aria-label="Jugadores en el banquillo" className="flex flex-wrap gap-x-3 gap-y-6 px-0.5 pt-2">
            {lists.bench.map((id) => (
              <li key={id} className={draggingId === id ? "opacity-60" : undefined}>
                {magnetOf("bench", id, () => press({ place: "bench", playerId: id }))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-body px-2">Nadie en el banquillo.</p>
        )}
      </section>

      <section aria-labelledby={`${ids}-out`} data-drop-zone="out" className="min-h-28 rounded-md bg-board-2 px-1 py-2">
        <h3 id={`${ids}-out`} className="type-title mb-3 px-2 text-[15px]">
          No viene
        </h3>
        {lists.out.length > 0 ? (
          <ul aria-label="Jugadores que no vienen" className="flex flex-wrap gap-x-3 gap-y-6 px-0.5 pt-2">
            {lists.out.map((id) => (
              <li key={id} className={draggingId === id ? "flex flex-col items-center gap-2 opacity-60" : "flex flex-col items-center gap-2"}>
                {magnetOf("out", id, () => lift(id))}
                <button
                  type="button"
                  className="action type-action min-h-11 px-3"
                  data-tone="outline"
                  aria-label={`Convocar a ${nameOf(id)}`}
                  onClick={() => edit(toBench(board, id))}
                >
                  Convocar
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-body px-2">Todos están convocados.</p>
        )}
      </section>

      <p className="type-body font-bold">{`Titulares: ${starters} de ${format.playersOnField} · Convocados: ${starters + lists.bench.length}`}</p>
      {starters === 0 ? (
        <p className="type-body">Elige al menos un titular.</p>
      ) : starters !== format.playersOnField ? (
        <p role="status" className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
          {`El formato pide ${format.playersOnField} titulares. Puedes guardar igualmente.`}
        </p>
      ) : null}
      <FormMessage error={error} />
      <ActionButton tone="primary" label="Guardar alineación" disabled={saving || starters === 0} onPress={() => void save()} />
    </div>
  );
}
