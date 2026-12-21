"use client";

import { useEffect, useRef } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { lastSyncOf, type Holder } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/claim-holder";

type TakeoverDialogProps = {
  holder: Holder;
  busy: boolean;
  /** The epoch moved while the dialog was open: what is shown is the fresh data and the coach confirms again (S43.2). */
  refreshed: boolean;
  error: string | null;
  /** Tests pin the zone; the console shows the coach's own. */
  timeZone?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

function syncSentence(holder: Holder, timeZone: string | undefined): string {
  const last = lastSyncOf(holder, timeZone);
  if (last === null) return "No se sabe cuándo subió por última vez ese dispositivo.";
  return last.kind === "synced"
    ? `Ese dispositivo hizo su última subida a las ${last.time}.`
    : `Ese dispositivo no ha subido nada desde que reservó el partido a las ${last.time}.`;
}

/**
 * The takeover confirmation (MRC-4, S40): who held the match last and what happens to what that device has not
 * uploaded. It sits in the flow of the console, not over it, so the log and the minutes stay readable.
 */
export function TakeoverDialog({ holder, busy, refreshed, error, timeZone, onConfirm, onCancel }: TakeoverDialogProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    heading.current?.focus();
    return () => previous?.focus();
  }, []);

  return (
    <section role="dialog" aria-modal="false" aria-labelledby="takeover-heading" className="flex flex-col gap-3 border-l-4 border-magnet bg-board-2 px-3 py-3">
      <h2 id="takeover-heading" ref={heading} tabIndex={-1} className="type-title">
        Tomar el relevo del partido
      </h2>
      {refreshed ? <p className="type-body font-bold">Otro dispositivo ha tomado el partido mientras tanto. Revisa los datos y confirma de nuevo.</p> : null}
      <p className="type-body">{syncSentence(holder, timeZone)}</p>
      <p className="type-body">Lo que ese dispositivo no haya subido se rechazará y quedará guardado solo en él.</p>
      {error === null ? null : (
        <p role="alert" className="type-body font-bold">
          {error}
        </p>
      )}
      <div className="grid grid-cols-1 gap-2">
        <ActionButton tone="primary" label={busy ? "Tomando el relevo…" : "Sí, tomar el relevo"} disabled={busy} onPress={onConfirm} />
        <ActionButton tone="outline" label="Cancelar" onPress={onCancel} />
      </div>
    </section>
  );
}
