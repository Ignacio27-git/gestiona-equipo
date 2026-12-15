"use client";

import { useEffect, useRef, useState } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import type { LiveStep } from "@/application/match/live-view";

type PeriodControlsProps = {
  next: LiveStep;
  /** Current or last period, 0 before kickoff. */
  period: number;
  periods: number;
  /** A period end that «Deshacer» may still void (nothing started after it). */
  canUndo: boolean;
  /** A failed save is waiting for the coach: nothing new is recorded meanwhile. */
  disabled: boolean;
  onStart: () => void;
  onEnd: () => void;
  onUndo: () => void;
};

/**
 * Kickoff, period end and the undo of a period end. Ending asks first (a mis-tap would stop the clock for good); once
 * confirmed, a persistent «Deshacer» stays until the next period starts, then the server refuses it too (S4.6).
 */
export function PeriodControls({ next, period, canUndo, disabled, onStart, onEnd, onUndo }: PeriodControlsProps) {
  const [asking, setAsking] = useState(false);
  const safeAnswer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) safeAnswer.current?.focus();
  }, [asking]);

  return (
    <div className="flex flex-col gap-3">
      {next === "start" ? (
        <ActionButton tone="primary" label={period === 0 ? "Empezar partido" : `Empezar periodo ${period + 1}`} icon="play" disabled={disabled} onPress={onStart} />
      ) : null}

      {next === "play" && !asking ? (
        <ActionButton tone="outline" label="Terminar periodo" disabled={disabled} onPress={() => setAsking(true)} />
      ) : null}

      {next === "play" && asking ? (
        <div role="group" aria-label="Confirmar el final del periodo" className="flex flex-col gap-2 rounded-md border-2 border-ink bg-board-2 p-3">
          <p className="type-body font-bold">{`¿Terminar el periodo ${period}?`}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              ref={safeAnswer}
              type="button"
              className="action type-action min-h-16"
              data-tone="outline"
              onClick={() => setAsking(false)}
            >
              No, seguir
            </button>
            <ActionButton
              tone="magnet"
              label="Sí, terminar"
              disabled={disabled}
              onPress={() => {
                setAsking(false);
                onEnd();
              }}
            />
          </div>
        </div>
      ) : null}

      {next === "ended" ? <p className="type-title text-center">Partido terminado</p> : null}

      {canUndo ? (
        <div role="status" className="flex items-center justify-between gap-3 rounded-md border-l-4 border-line-strong bg-board-2 px-3 py-2">
          <span className="type-body font-bold">{`Periodo ${period} terminado.`}</span>
          <ActionButton tone="outline" label="Deshacer" hug disabled={disabled} onPress={onUndo} />
        </div>
      ) : null}
    </div>
  );
}
