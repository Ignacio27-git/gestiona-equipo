"use client";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import type { LiveFailure } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-live-log";
import type { WakeLockStatus } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-wake-lock";

type LiveStatusProps = {
  wakeLock: WakeLockStatus;
  failure: LiveFailure | null;
  /** Events shown but not yet stored on the device. */
  pending: number;
  /** False when the device could not open its own storage and keeps the match in memory only (PD2); null while opening. */
  durable: boolean | null;
  onRetry: () => void;
  onDiscard: () => void;
};

const WAKE_HINT: Record<Exclude<WakeLockStatus, "active">, string> = {
  released: "La pantalla puede apagarse: desactiva el bloqueo automático o vuelve a esta pestaña.",
  unsupported: "Tu navegador no puede mantener la pantalla encendida: desactiva el bloqueo automático del móvil.",
};

/**
 * The notes at the top of the console: whether the screen is being kept on (best effort, never an error), when a save
 * failed, the retry, and, for as long as the device cannot keep the match, a permanent warning (PD2). An unsaved
 * action is never shown as saved without this note (R4.17).
 */
export function LiveStatus({ wakeLock, failure, pending, durable, onRetry, onDiscard }: LiveStatusProps) {
  return (
    <div className="flex flex-col gap-2">
      {durable === false ? (
        <div role="alert" className="flex flex-col gap-1 border-l-4 border-magnet bg-board-2 px-3 py-2">
          <p className="type-body font-bold">Este dispositivo no guarda el partido.</p>
          <p className="type-body">Si cierras o recargas esta pantalla se perderá lo que lleves registrado. Mantenla abierta hasta el final.</p>
        </div>
      ) : null}
      {failure ? (
        <div role="alert" className="flex flex-col gap-2 border-l-4 border-magnet bg-board-2 px-3 py-2">
          <p className="type-body font-bold">{failure.message}</p>
          <p className="type-body">{pending === 1 ? "1 cambio sin guardar." : `${pending} cambios sin guardar.`}</p>
          {failure.retryable ? (
            <ActionButton tone="primary" label="Reintentar" onPress={onRetry} />
          ) : (
            <ActionButton tone="outline" label="Descartar" onPress={onDiscard} />
          )}
        </div>
      ) : null}
      <p className="type-label text-ink-2">{wakeLock === "active" ? "Pantalla encendida" : WAKE_HINT[wakeLock]}</p>
    </div>
  );
}
