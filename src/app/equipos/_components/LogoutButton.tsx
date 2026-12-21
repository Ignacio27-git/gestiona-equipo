"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { readDeviceUnsent, type DeviceUnsent } from "@/app/_local-store/pending-events";
import { ActionButton } from "@/app/_components/action-button/ActionButton";

const events = (n: number): string => (n === 1 ? "1 evento" : `${n} eventos`);

function Warning({ unsent, onKeep, onConfirm }: { unsent: DeviceUnsent; onKeep: () => void; onConfirm: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div role="alertdialog" aria-labelledby="logout-warning-heading" className="flex flex-col gap-2 border-l-4 border-magnet bg-board-2 px-3 py-3">
      <h2 id="logout-warning-heading" ref={heading} tabIndex={-1} className="type-title">
        Hay eventos sin subir
      </h2>
      {unsent.pending > 0 ? (
        <p className="type-body">
          {`Este dispositivo guarda ${events(unsent.pending)} sin subir. Si sales ahora no se ${unsent.pending === 1 ? "subirá" : "subirán"} hasta que vuelvas a entrar y abras el partido.`}
        </p>
      ) : null}
      {unsent.orphans > 0 ? (
        <p className="type-body">
          {`Al llegar a la pantalla de entrada se ${unsent.orphans === 1 ? "eliminará 1 evento que no se subió" : `eliminarán ${unsent.orphans} eventos que no se subieron`} porque otro dispositivo llevaba el partido.`}
        </p>
      ) : null}
      <p className="type-body">Salir no borra nada por sí mismo.</p>
      <ActionButton tone="primary" label="Salir de todos modos" submit onPress={onConfirm} />
      <ActionButton tone="outline" label="Cancelar" onPress={onKeep} />
    </div>
  );
}

/**
 * Signs out (ES-11). When this device still holds events the server does not have, it warns first: how many are pending
 * (they stay on the device and upload after signing in and opening the match) and how many unuploaded events will be
 * deleted on reaching the sign-in page. Signing out itself never deletes or alters anything, whether confirmed or not;
 * cancelling keeps the session. With nothing unuploaded it signs out at once.
 */
export function LogoutButton({ action }: { action: () => Promise<void> }) {
  const form = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const [unsent, setUnsent] = useState<DeviceUnsent | null>(null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (confirmed.current) {
      confirmed.current = false;
      return;
    }
    event.preventDefault();
    void readDeviceUnsent().then((found) => {
      if (found.pending === 0 && found.orphans === 0) {
        confirmed.current = true;
        form.current?.requestSubmit();
      } else {
        setUnsent(found);
      }
    });
  };

  return (
    <form ref={form} action={action} onSubmit={onSubmit} className="mt-auto grid">
      {unsent === null ? (
        <ActionButton tone="outline" label="Salir" submit />
      ) : (
        <Warning
          unsent={unsent}
          onKeep={() => setUnsent(null)}
          onConfirm={() => {
            confirmed.current = true;
          }}
        />
      )}
    </form>
  );
}
