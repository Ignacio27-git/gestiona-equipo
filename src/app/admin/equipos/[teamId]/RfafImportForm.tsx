"use client";

import { useActionState, useState } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { TextField } from "@/app/_components/text-field/TextField";
import { importRfafTeamAction, type RfafImportState } from "@/app/admin/equipos/[teamId]/actions";
import { ImportSummaryView } from "@/app/admin/equipos/[teamId]/ImportSummaryView";

const IDLE: RfafImportState = { kind: "idle" };

/**
 * One click opens the confirmation, a second one runs the import (no preview step). Since 3.3 the page shows it only
 * for a team without a stored RFAF source, which also asks for both RFAF links; a team that has one refreshes instead. The posted fields are the team id and those links only.
 */
export function RfafImportForm({ teamId, hasSource }: { teamId: string; hasSource: boolean }) {
  const [state, action, pending] = useActionState(importRfafTeamAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  // Cancelling dismisses the current error; the next submission returns a new state object, which shows again.
  const [dismissed, setDismissed] = useState<RfafImportState | null>(null);

  if (state.kind === "done") return <ImportSummaryView summary={state.summary} title="Resultado de la importación" notice="Importación completada." />;

  const urls = state.kind === "error" ? state.urls : undefined;
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="teamId" value={teamId} />
      {hasSource ? null : (
        <div key={`${urls?.calendarUrl ?? ""}|${urls?.teamUrl ?? ""}`} className="flex flex-col gap-4">
          <TextField label="Enlace del calendario" name="calendarUrl" type="url" autoComplete="off" required defaultValue={urls?.calendarUrl} />
          <TextField label="Enlace del equipo" name="teamUrl" type="url" autoComplete="off" required defaultValue={urls?.teamUrl} />
        </div>
      )}
      {pending ? <FormMessage notice="Importando desde la RFAF…" /> : null}
      {state.kind === "error" && !pending && state !== dismissed ? <FormMessage error={state.message} /> : null}
      {confirming ? (
        <>
          <p className="type-body">
            Se consultará la RFAF una vez y se añadirán los jugadores y los partidos que falten. No se modifica ni se borra nada de lo que ya existe.
          </p>
          <ActionButton tone="primary" label="Confirmar importación" submit disabled={pending} />
          <ActionButton tone="outline" label="Cancelar" disabled={pending} onPress={() => {
              setConfirming(false);
              setDismissed(state);
            }} />
        </>
      ) : (
        <ActionButton tone="primary" label="Importar desde la RFAF" onPress={() => setConfirming(true)} />
      )}
    </form>
  );
}
