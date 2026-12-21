"use client";

import { useState } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import type { SyncChip as SyncChipModel } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/sync-chip";

type SyncChipProps = {
  chip: SyncChipModel;
  teamId: string;
  matchId: string;
  /** «Reintentar» on a rejection stall (ES-4). */
  onRetry: () => void;
  /** Confirmed «Descartar este evento» (ES-4.1). */
  onDiscard: () => void;
};

const unsent = (n: number): string => (n === 1 ? "1 evento sin subir" : `${n} eventos sin subir`);

/**
 * The console's upload state (LC9, ES-9): text, never colour alone, and never in the way of the recording controls.
 * The buttons exist only for a rejection stall; a lost claim is an error without any, because the claim gate owns it.
 */
export function SyncChip({ chip, teamId, matchId, onRetry, onDiscard }: SyncChipProps) {
  const [confirming, setConfirming] = useState(false);

  switch (chip.kind) {
    case "synced":
      return (
        <p role="status" className="type-label text-ink-2">
          Sincronizado
        </p>
      );
    case "pending":
      return (
        <div role="status" className="flex flex-col gap-2">
          <p className="type-label text-ink-2">{unsent(chip.pending)}</p>
          {chip.sessionExpired ? (
            <>
              <p className="type-body">Tu sesión ha caducado. Entra de nuevo para subirlos; no se pierde nada.</p>
              <LinkButton href={`/entrar?next=${encodeURIComponent(`/equipos/${teamId}/partidos/${matchId}/directo`)}`} tone="outline" label="Entrar de nuevo" />
            </>
          ) : null}
        </div>
      );
    case "offline":
      return (
        <p role="status" className="type-label text-ink-2">
          {chip.pending > 0 ? `Sin conexión · ${unsent(chip.pending)}` : "Sin conexión"}
        </p>
      );
    case "error":
      if (chip.cause === "claim-lost") {
        return (
          <div role="alert" className="flex flex-col gap-1 border-l-4 border-magnet bg-board-2 px-3 py-2">
            <p className="type-body font-bold">Error: otro dispositivo lleva el partido</p>
            <p className="type-body">Lo que este dispositivo registró antes no se subirá.</p>
          </div>
        );
      }
      return (
        <div role="alert" className="flex flex-col gap-2 border-l-4 border-magnet bg-board-2 px-3 py-2">
          <p className="type-body font-bold">Error al subir</p>
          <p className="type-body">{chip.message}</p>
          {confirming ? (
            <>
              <p className="type-body">Este evento no se ha subido y no se puede recuperar. Después registra la corrección como un evento nuevo.</p>
              <ActionButton
                tone="primary"
                label="Sí, descartar"
                onPress={() => {
                  setConfirming(false);
                  onDiscard();
                }}
              />
              <ActionButton tone="outline" label="Cancelar" onPress={() => setConfirming(false)} />
            </>
          ) : (
            <>
              <ActionButton tone="primary" label="Reintentar" onPress={onRetry} />
              <ActionButton tone="outline" label="Descartar este evento" onPress={() => setConfirming(true)} />
            </>
          )}
        </div>
      );
  }
}
