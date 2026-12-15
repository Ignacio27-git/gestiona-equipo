"use client";

import { ScorerPicker } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/ScorerPicker";
import { WhenFields } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/WhenFields";
import { lateGoalReady, type LateGoalAction, type LateGoalState } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/goal-draft";
import type { ScorerGroups } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/scorer-groups";
import { warningMessage } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/warning-messages";
import { Icon } from "@/app/_components/icon/Icon";
import type { MatchWarning } from "@/domain/match";

type LateGoalFormProps = {
  groups: ScorerGroups;
  /** Periods of the frozen format. */
  periods: number;
  state: LateGoalState;
  /** What recording it would warn about (scorer not on the field at that minute...): shown, never blocking. */
  warnings: readonly MatchWarning[];
  /** A failed save is pending: the confirmation is inert. */
  disabled: boolean;
  onChange: (action: LateGoalAction) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

const SIDES = [
  { side: "ours", label: "Gol nuestro" },
  { side: "rival", label: "Gol del rival" },
] as const;

/**
 * Enter a forgotten goal afterwards: side, scorer (ours), and the period and minute of played time. The goal is placed
 * at that minute, so the preview can warn that the scorer was not on the field then; it never blocks the confirmation.
 */
export function LateGoalForm({ groups, periods, state, warnings, disabled, onChange, onConfirm, onCancel }: LateGoalFormProps) {
  const ready = lateGoalReady(state, periods);
  const all = [...groups.pitch, ...groups.bench, ...groups.guests];
  const scorerName = all.find((player) => player.id === state.scorer)?.name ?? null;
  const summary =
    state.side === "rival" ? "Gol del rival" : state.ownGoal ? "Gol en propia puerta del rival" : `Gol de ${scorerName ?? ""}`;
  const selected = state.ownGoal ? "own-goal" : state.scorer;

  return (
    <div role="group" aria-label="Añadir gol olvidado" className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="type-label mb-1.5 text-ink-2">¿De quién es el gol?</legend>
        {SIDES.map((option) => (
          <label
            key={option.side}
            className="type-body flex min-h-14 cursor-pointer items-center gap-3 rounded-md border-2 border-line-strong bg-board px-3 has-checked:border-ink has-checked:bg-board-2"
          >
            <input
              type="radio"
              name="late-goal-side"
              checked={state.side === option.side}
              onChange={() => onChange({ type: "side", side: option.side })}
              className="size-5 accent-primary"
            />
            <span>{option.label}</span>
          </label>
        ))}
      </fieldset>

      {state.side === "ours" ? (
        <ScorerPicker
          {...groups}
          selected={selected}
          autoFocus={false}
          onPick={(playerId) => onChange({ type: "scorer", playerId })}
          onOwnGoal={() => onChange({ type: "own-goal" })}
        />
      ) : null}

      <WhenFields
        period={state.period}
        minute={state.minute}
        periods={periods}
        onPeriod={(period) => onChange({ type: "period", period })}
        onMinute={(text) => onChange({ type: "minute", text })}
      />

      {ready ? (
        <div role="group" aria-label="Confirmar el gol" className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
          <p className="type-body font-bold">{summary}</p>
          <p className="type-body text-ink-2">{`Periodo ${state.period}, minuto ${state.minute.trim()}`}</p>
          {warnings.length > 0 ? (
            <ul role="status" className="flex flex-col gap-1 border-l-4 border-line-strong pl-3">
              {warnings.map((warning, index) => (
                <li key={`${warning.code}-${index}`} className="type-body">
                  {warningMessage(warning)}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="action type-action min-h-16" data-tone="outline" onClick={onCancel}>
              <Icon name="x" />
              <span>Cancelar</span>
            </button>
            <button
              type="button"
              className="action type-action min-h-16"
              data-tone="primary"
              disabled={disabled}
              aria-disabled={disabled ? true : undefined}
              onClick={disabled ? undefined : onConfirm}
            >
              <Icon name="ball" />
              <span>Añadir gol</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="type-body text-ink-2">Elige quién marcó, el periodo y el minuto.</p>
          <button type="button" className="action type-action min-h-16" data-tone="outline" onClick={onCancel}>
            Cancelar
          </button>
        </>
      )}
    </div>
  );
}
