"use client";

import { useEffect, useRef } from "react";

import { Icon } from "@/app/_components/icon/Icon";

type FormationChangeBarProps = {
  /** The formation the pitch is previewing, for example "2-3-1". */
  formationName: string;
  /** The confirm step is blocked (a failed save is pending); cancelling stays possible. */
  disabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Confirm step of a formation change: the pitch already shows the automatic remap, nothing is recorded until the coach
 * confirms. The confirm button takes the focus so a keyboard or screen-reader user finishes without a pointer.
 */
export function FormationChangeBar({ formationName, disabled = false, onConfirm, onCancel }: FormationChangeBarProps) {
  const confirm = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirm.current?.focus();
  }, []);

  return (
    <div role="group" aria-label="Confirmar el cambio de formación" className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
      <p className="type-body font-bold">{`Vista previa de la formación ${formationName}. Aún no se ha guardado nada.`}</p>
      <div className="grid grid-cols-[2fr_3fr] gap-2">
        <button type="button" className="action type-action min-h-16" data-tone="outline" onClick={onCancel}>
          <Icon name="x" />
          <span>Cancelar</span>
        </button>
        <button
          ref={confirm}
          type="button"
          className="action type-action min-h-16"
          data-tone="primary"
          aria-disabled={disabled ? true : undefined}
          onClick={disabled ? undefined : onConfirm}
        >
          <Icon name="exchange" />
          <span>{`Cambiar a ${formationName}`}</span>
        </button>
      </div>
    </div>
  );
}
