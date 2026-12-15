"use client";

import { useEffect, useRef } from "react";

import { Icon } from "@/app/_components/icon/Icon";

type SwapBarProps = {
  firstName: string;
  secondName: string;
  /** The confirm step is blocked (for example while saving); cancelling stays possible. */
  disabled?: boolean;
  /** The confirm button takes the focus (default). A form that is still being typed in keeps it. */
  focusOnReady?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Confirm step of a swap between two players on the pitch. It is not a substitution: nobody enters or leaves, so it
 * has its own copy and icon. «Intercambiar» takes the focus so a keyboard or screen-reader user finishes without a pointer.
 */
export function SwapBar({ firstName, secondName, disabled = false, focusOnReady = true, onConfirm, onCancel }: SwapBarProps) {
  const confirm = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focusOnReady) confirm.current?.focus();
  }, [focusOnReady]);

  return (
    <div role="group" aria-label="Confirmar el intercambio" className="flex flex-col gap-3 rounded-md border-2 border-ink bg-board-2 p-3">
      <p className="type-body font-bold">
        <span>{firstName}</span>{" "}
        <span aria-hidden="true">↔</span>
        <span className="sr-only"> intercambia con </span>{" "}
        <span>{secondName}</span>
      </p>

      {/* Unequal columns: «Intercambiar» is the longest label and must fit its button at 360 px. */}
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
          <span>Intercambiar</span>
        </button>
      </div>
    </div>
  );
}
