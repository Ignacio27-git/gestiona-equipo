"use client";

import { useEffect, useRef } from "react";

import { Icon } from "@/app/_components/icon/Icon";
import { warningMessage } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/warning-messages";
import type { MatchWarning } from "@/domain/match";

type SubstitutionBarProps = {
  outName: string | null;
  inName: string | null;
  /** What recording this change would warn about (D-10): shown, never blocking. */
  warnings: readonly MatchWarning[];
  /** Where a late substitution lands («Periodo 1, minuto 11»); absent for a live change. */
  when?: string;
  /** The complete pair takes the focus (default). A form that is still being typed in keeps it. */
  focusOnReady?: boolean;
  disabled: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Confirm step of a substitution, shared by the two-tap and the drag paths. It appears as soon as one player is
 * chosen; with both chosen it names them, previews the warnings and offers «Cambio». The confirm button takes the
 * focus so a keyboard or screen-reader user finishes without any pointer (R4.9).
 */
export function SubstitutionBar({ outName, inName, warnings, when, focusOnReady = true, disabled, onConfirm, onCancel }: SubstitutionBarProps) {
  const confirm = useRef<HTMLButtonElement>(null);
  const ready = outName !== null && inName !== null;

  useEffect(() => {
    if (ready && focusOnReady) confirm.current?.focus();
  }, [ready, focusOnReady]);

  if (outName === null && inName === null) return null;

  return (
    <div role="group" aria-label="Confirmar el cambio" className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
      {ready ? (
        <p className="type-body font-bold">
          <span>{`Sale ${outName}`}</span>
          {" · "}
          <span>{`Entra ${inName}`}</span>
        </p>
      ) : (
        <p className="type-body font-bold">{outName === null ? "Elige ahora a un jugador del campo." : "Elige ahora a un jugador del banquillo."}</p>
      )}

      {ready && when ? <p className="type-body text-ink-2">{when}</p> : null}

      {ready && warnings.length > 0 ? (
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
        {ready ? (
          <button
            ref={confirm}
            type="button"
            className="action type-action min-h-16"
            data-tone="primary"
            disabled={disabled}
            aria-disabled={disabled ? true : undefined}
            onClick={disabled ? undefined : onConfirm}
          >
            <Icon name="swap" />
            <span>Cambio</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
