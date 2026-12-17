"use client";

import { useActionState, useState } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { ChoiceField } from "@/app/_components/choice-field/ChoiceField";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { TextField } from "@/app/_components/text-field/TextField";
import {
  createRfafTeamAction,
  previewRfafTeamAction,
  type RfafConfirmState,
  type RfafLinks,
  type RfafPreviewState,
} from "@/app/admin/equipos/nuevo/rfaf/actions";
import type { TeamPreview } from "@/application/importer/team-onboarding";

type Option = { id: string; label: string };

const IDLE: RfafPreviewState = { kind: "idle", seq: 0 };
const CONFIRM_IDLE: RfafConfirmState = { error: null };
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «20 dic 2026» from an ISO date; no locale data needed, so server and browser agree. */
function shortDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

function fixtureDetail(fixture: TeamPreview["fixtures"][number]): string {
  const when = fixture.date === null ? "Fecha por confirmar" : [shortDate(fixture.date), fixture.time].filter(Boolean).join(" · ");
  return [fixture.round === null ? null : `Jornada ${fixture.round}`, when, fixture.isHome ? "Local" : "Visitante"]
    .filter(Boolean)
    .join(" · ");
}

export function RfafTeamForm({ options }: { options: readonly Option[] }) {
  const [state, previewAction, pending] = useActionState(previewRfafTeamAction, IDLE);
  // Editing a link after a preview makes that preview stale until a new one arrives.
  const [staleSeq, setStaleSeq] = useState(-1);
  const urls = state.kind === "idle" ? undefined : state.urls;
  const preview = state.kind === "preview" && staleSeq !== state.seq && !pending ? state : null;

  return (
    <div className="flex flex-col gap-6">
      <form action={previewAction} className="flex flex-col gap-4">
        <div key={state.seq} onInput={() => setStaleSeq(state.seq)} className="flex flex-col gap-4">
          <TextField label="Enlace del calendario" name="calendarUrl" type="url" autoComplete="off" required defaultValue={urls?.calendarUrl} />
          <TextField label="Enlace del equipo" name="teamUrl" type="url" autoComplete="off" required defaultValue={urls?.teamUrl} />
        </div>
        {pending ? <FormMessage notice="Consultando la RFAF…" /> : null}
        {state.kind === "error" && !pending ? (
          <>
            <FormMessage error={state.message} />
            <LinkButton href="/admin/equipos/nuevo" tone="outline" label="Dar de alta a mano" />
          </>
        ) : null}
        <ActionButton tone="primary" label="Ver vista previa" submit disabled={pending} />
      </form>
      {preview ? <PreviewAndConfirm key={preview.seq} urls={preview.urls} preview={preview.preview} options={options} /> : null}
    </div>
  );
}

function PreviewAndConfirm({ urls, preview, options }: { urls: RfafLinks; preview: TeamPreview; options: readonly Option[] }) {
  const [state, confirmAction, pending] = useActionState(createRfafTeamAction, CONFIRM_IDLE);

  return (
    <section aria-label="Vista previa" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="type-title">{preview.teamName}</h2>
        <h3 className="type-label text-ink-2">
          Jugadores
        </h3>
        <ul aria-label="Jugadores" className="flex flex-col gap-1">
          {preview.players.map((player, index) => (
            <li key={`${index}-${player.name}`} className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
              {player.name}
            </li>
          ))}
        </ul>
        <h3 className="type-label text-ink-2">Partidos</h3>
        <ul aria-label="Partidos" className="flex flex-col gap-1">
          {preview.fixtures.map((fixture, index) => (
            <li key={index} className="flex flex-col border-l-4 border-line-strong bg-board-2 px-3 py-2">
              <span className="type-body">{fixture.opponent}</span>
              <span className="type-label text-ink-2">{fixtureDetail(fixture)}</span>
            </li>
          ))}
        </ul>
      </div>
      <form action={confirmAction} className="flex flex-col gap-4">
        <input type="hidden" name="calendarUrl" value={urls.calendarUrl} />
        <input type="hidden" name="teamUrl" value={urls.teamUrl} />
        <div key={`${state.values?.name ?? ""}|${state.values?.preset ?? ""}|${state.values?.kitName ?? ""}`} className="flex flex-col gap-4">
          <TextField label="Nombre del equipo" name="name" autoComplete="off" required defaultValue={state.values?.name ?? preview.teamName} />
          <TextField label="Nombre de la primera equipación" name="kitName" autoComplete="off" required defaultValue={state.values?.kitName} />
          <ChoiceField name="preset" legend="Formato de partido" options={options} defaultValue={state.values?.preset} />
        </div>
        <FormMessage error={state.error} />
        <ActionButton tone="primary" label="Crear equipo" submit disabled={pending} />
      </form>
    </section>
  );
}
