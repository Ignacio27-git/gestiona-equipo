"use client";

import { useId } from "react";

import { SubstitutionBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SubstitutionBar";
import { WhenFields } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/WhenFields";
import {
  lateSubstitutionReady,
  type LateSubstitutionAction,
  type LateSubstitutionState,
} from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/late-substitution-draft";
import type { MatchWarning } from "@/domain/match";

type LateSubstitutionFormProps = {
  /** Everybody called up, in call-up order. */
  players: readonly { readonly id: string; readonly name: string }[];
  /** Periods of the frozen format. */
  periods: number;
  state: LateSubstitutionState;
  /** What recording it would warn about (clamp, unplayed period, reentry...): shown, never blocking (MC7). */
  warnings: readonly MatchWarning[];
  /** A failed save is pending: the confirmation is inert. */
  disabled: boolean;
  onChange: (action: LateSubstitutionAction) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

const FIELD = "type-body min-h-14 w-full rounded-md border-2 border-line-strong bg-board px-3 text-ink";

/**
 * Enter a forgotten substitution afterwards: who goes out and who comes in (called-up players only), and the period
 * and minute of played time where it belongs. Once complete, the shared confirm bar previews the warnings; they never
 * block the confirmation, only an incomplete draft or a pending failed save does.
 */
export function LateSubstitutionForm({ players, periods, state, warnings, disabled, onChange, onConfirm, onCancel }: LateSubstitutionFormProps) {
  const id = useId();
  const ready = lateSubstitutionReady(state, periods);
  const nameOf = (playerId: string | null) => players.find((player) => player.id === playerId)?.name ?? null;

  const select = (field: "out" | "in", label: string, value: string | null) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-${field}`} className="type-label text-ink-2">
        {label}
      </label>
      <select
        id={`${id}-${field}`}
        className={FIELD}
        value={value ?? ""}
        onChange={(event) => onChange({ type: field, playerId: event.target.value === "" ? null : event.target.value })}
      >
        <option value="">Elige un jugador</option>
        {players.map((player) => (
          <option key={player.id} value={player.id}>
            {player.name}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div role="group" aria-label="Añadir cambio olvidado" className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
      {select("out", "Sale", state.out)}
      {select("in", "Entra", state.in)}
      <WhenFields
        period={state.period}
        minute={state.minute}
        periods={periods}
        onPeriod={(period) => onChange({ type: "period", period })}
        onMinute={(text) => onChange({ type: "minute", text })}
      />

      {ready ? (
        <SubstitutionBar
          outName={nameOf(state.out)}
          inName={nameOf(state.in)}
          when={`Periodo ${state.period}, minuto ${state.minute.trim()}`}
          warnings={warnings}
          disabled={disabled}
          focusOnReady={false}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      ) : (
        <>
          <p className="type-body text-ink-2">Elige quién sale, quién entra, el periodo y el minuto.</p>
          <button type="button" className="action type-action min-h-16" data-tone="outline" onClick={onCancel}>
            Cancelar
          </button>
        </>
      )}
    </div>
  );
}
