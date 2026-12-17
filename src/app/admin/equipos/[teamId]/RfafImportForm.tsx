"use client";

import { useActionState, useState } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { TextField } from "@/app/_components/text-field/TextField";
import { importRfafTeamAction, type RfafImportState } from "@/app/admin/equipos/[teamId]/actions";
import type { ImportSummary } from "@/application/importer/team-importer";

const IDLE: RfafImportState = { kind: "idle" };

const ROWS: readonly { label: string; value: (summary: ImportSummary) => number }[] = [
  { label: "Jugadores añadidos", value: (s) => s.playersAdded },
  { label: "Jugadores omitidos (ya existían)", value: (s) => s.playersSkipped },
  { label: "Partidos añadidos", value: (s) => s.matchesAdded },
  { label: "Partidos omitidos (ya existían)", value: (s) => s.matchesSkipped },
  { label: "Partidos omitidos (sin fecha)", value: (s) => s.fixturesWithoutDate },
];

/**
 * One click opens the confirmation, a second one runs the import (no preview step). A team without stored
 * links also asks for both RFAF links. The posted fields are the team id and those links only.
 */
export function RfafImportForm({ teamId, hasSource }: { teamId: string; hasSource: boolean }) {
  const [state, action, pending] = useActionState(importRfafTeamAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  // Cancelling dismisses the current error; the next submission returns a new state object, which shows again.
  const [dismissed, setDismissed] = useState<RfafImportState | null>(null);

  if (state.kind === "done") return <ImportSummaryView summary={state.summary} />;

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

function ImportSummaryView({ summary }: { summary: ImportSummary }) {
  return (
    <section aria-label="Resultado de la importación" className="flex flex-col gap-3">
      <FormMessage notice="Importación completada." />
      {summary.linksAlreadyRegistered ? (
        <FormMessage notice="Los enlaces ya estaban registrados: se mantienen los guardados y no se han modificado." />
      ) : null}
      <dl className="flex flex-col gap-1">
        {ROWS.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 border-l-4 border-line-strong bg-board-2 px-3 py-2">
            <dt className="type-body">{row.label}</dt>
            <dd className="type-team">{row.value(summary)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
