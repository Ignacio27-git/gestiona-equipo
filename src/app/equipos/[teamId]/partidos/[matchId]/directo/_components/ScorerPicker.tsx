"use client";

import { useEffect, useRef } from "react";

import type { PickerPlayer } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/scorer-groups";

type ScorerPickerProps = {
  pitch: readonly PickerPlayer[];
  bench: readonly PickerPlayer[];
  guests: readonly PickerPlayer[];
  /** One tap on a player. */
  onPick: (playerId: string) => void;
  /** The rival put the ball in their own net: no scorer of ours. */
  onOwnGoal: () => void;
  /** Absent inside a form that has its own cancel. */
  onCancel?: () => void;
  /** The chosen player id, or "own-goal" (form use only): shown with `aria-pressed`, never by colour alone. */
  selected?: string | null;
  /** The first option takes the focus when the picker opens (default). */
  autoFocus?: boolean;
};

const label = (player: PickerPlayer) => (player.number === null ? player.name : `${player.number} · ${player.name}`);

/**
 * Who scored: players of the field, the bench and the match's guests, then the rival's own goal. One tap picks; the
 * picker offers nobody new (no guest creation). The first option takes the focus so the keyboard and screen readers
 * land inside it as it opens.
 */
export function ScorerPicker({ pitch, bench, guests, onPick, onOwnGoal, onCancel, selected = null, autoFocus = true }: ScorerPickerProps) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoFocus) root.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [autoFocus]);

  const groups = [
    { name: "En el campo", players: pitch },
    { name: "Banquillo", players: bench },
    { name: "Invitados", players: guests },
  ].filter((group) => group.players.length > 0);

  return (
    <div ref={root} role="group" aria-label="¿Quién ha marcado?" className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
      {groups.map((group) => (
        <div key={group.name} role="group" aria-label={group.name} className="flex flex-col gap-2">
          <p aria-hidden="true" className="type-label text-ink-2">
            {group.name}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {group.players.map((player) => (
              <button
                key={player.id}
                type="button"
                className="action type-action min-h-16 min-w-0 [overflow-wrap:anywhere]"
                data-tone="outline"
                aria-pressed={selected === null ? undefined : selected === player.id}
                onClick={() => onPick(player.id)}
              >
                {label(player)}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div role="group" aria-label="En propia puerta del rival" className="flex flex-col gap-2">
        <p aria-hidden="true" className="type-label text-ink-2">
          En propia puerta del rival
        </p>
        <button
          type="button"
          className="action type-action min-h-16"
          data-tone="outline"
          aria-pressed={selected === null ? undefined : selected === "own-goal"}
          onClick={onOwnGoal}
        >
          Autogol del rival
        </button>
      </div>

      {onCancel ? (
        <button type="button" className="action type-action min-h-16" data-tone="outline" onClick={onCancel}>
          Cancelar
        </button>
      ) : null}
    </div>
  );
}
