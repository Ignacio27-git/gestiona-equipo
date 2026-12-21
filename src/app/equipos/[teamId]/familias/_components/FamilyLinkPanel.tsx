"use client";

import { useActionState, useId, useState } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { INITIAL_STATE, type FamilyLinkState } from "@/app/equipos/[teamId]/familias/_lib/family-link-state";

export type FamilyLinkPanelStatus =
  | { readonly active: false }
  | { readonly active: true; readonly createdLabel: string; readonly rotatedLabel: string | null };

type FamilyLinkPanelProps = {
  teamId: string;
  status: FamilyLinkPanelStatus;
  /** The server action; passed in by the page so the panel never imports server code. */
  action: (previous: FamilyLinkState, data: FormData) => Promise<FamilyLinkState>;
};

type Confirming = "regenerate" | "deactivate" | null;

const CONFIRMATIONS = {
  regenerate: {
    label: "Confirmar regeneración",
    text: "¿Regenerar el enlace? El anterior dejará de funcionar de inmediato y tendrás que compartir el nuevo.",
    action: "Sí, regenerar",
  },
  deactivate: {
    label: "Confirmar desactivación",
    text: "¿Desactivar el enlace? Las familias que lo tengan dejarán de ver el calendario de inmediato.",
    action: "Sí, desactivar",
  },
} as const;

function SharedLink({ token }: { token: string }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  // Built here, in the browser, from the page's own origin: the server never needs to know it (FL-6).
  const link = `${window.location.origin}/familias/${token}`;

  const copy = () => {
    navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };

  return (
    <section aria-label="Enlace nuevo" className="flex flex-col gap-3 rounded-lg border-2 border-ink bg-board p-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="type-label text-ink-2">
          Enlace para compartir
        </label>
        <input
          id={id}
          readOnly
          value={link}
          onFocus={(event) => event.currentTarget.select()}
          className="type-body min-h-14 w-full rounded-md border-2 border-line-strong bg-board px-3 text-ink"
        />
      </div>
      <p className="type-body text-ink-2">Cópialo ahora: por seguridad no se volverá a mostrar. Si lo pierdes, tendrás que regenerarlo.</p>
      <ActionButton tone="primary" label="Copiar enlace" onPress={copy} />
      {copied ? <FormMessage notice="Enlace copiado." /> : null}
    </section>
  );
}

function Confirmation({ teamId, kind, onCancel }: { teamId: string; kind: "regenerate" | "deactivate"; onCancel: () => void }) {
  const copy = CONFIRMATIONS[kind];
  return (
    <div role="group" aria-label={copy.label} className="flex flex-col gap-3 border-l-4 border-magnet bg-board-2 px-3 py-3">
      <p className="type-body">{copy.text}</p>
      <div className="grid grid-cols-2 gap-2">
        <ActionButton tone="magnet" label={copy.action} submit />
        <ActionButton tone="outline" label="Cancelar" onPress={onCancel} />
      </div>
      <input type="hidden" name="intent" value={kind} />
      <input type="hidden" name="confirmed" value="yes" />
      <input type="hidden" name="teamId" value={teamId} />
    </div>
  );
}

/**
 * The state of the team's family link and its three actions. The link itself exists only in the state the server
 * action returns, so it is shown once and lost on reload (FL-6); regenerating and deactivating need a second,
 * in-panel confirmation (FL-7, FL-8) that never changes the URL, so the shown link survives it.
 */
export function FamilyLinkPanel({ teamId, status, action }: FamilyLinkPanelProps) {
  const [state, formAction] = useActionState(action, INITIAL_STATE);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    // A new answer from the server closes whatever confirmation was open.
    setSeen(state);
    setConfirming(null);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Keyed by token: a regenerated link starts with no «Enlace copiado.», which referred to the dead one. */}
      {state.kind === "shown" ? <SharedLink key={state.token} token={state.token} /> : null}
      <FormMessage error={state.kind === "error" ? state.message : null} notice={state.kind === "deactivated" ? "Enlace desactivado. Las familias que lo tenían ya no pueden verlo." : null} />

      {status.active ? (
        <section aria-label="Estado del enlace" className="flex flex-col gap-3">
          <p className="type-title">Enlace activo</p>
          <p className="type-body text-ink-2">
            {`Creado el ${status.createdLabel}`}
            {status.rotatedLabel === null ? null : ` · Regenerado el ${status.rotatedLabel}`}
          </p>
          <p className="type-body text-ink-2">Por seguridad el enlace no se vuelve a mostrar. Si lo has perdido, regéneralo.</p>
          <div className="grid grid-cols-1 gap-2">
            <ActionButton tone="outline" label="Regenerar" onPress={() => setConfirming("regenerate")} />
            <ActionButton tone="outline" label="Desactivar enlace" onPress={() => setConfirming("deactivate")} />
          </div>
          {confirming === null ? null : (
            <form action={formAction}>
              <Confirmation teamId={teamId} kind={confirming} onCancel={() => setConfirming(null)} />
            </form>
          )}
        </section>
      ) : (
        <form action={formAction} className="flex flex-col gap-3">
          <p className="type-body">
            {state.kind === "deactivated" ? "Este equipo no tiene enlace activo." : "Este equipo aún no tiene enlace."} Al crearlo, las
            familias podrán ver el calendario (fecha, hora, rival, local o visitante, jornada y competición) desde el móvil, sin
            usuario ni contraseña.
          </p>
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="intent" value="create" />
          <ActionButton tone="primary" label="Crear enlace" submit />
        </form>
      )}
    </div>
  );
}
