import { ActionButton } from "@/app/_components/action-button/ActionButton";
import type { ClaimGateState } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-claim-gate";

type ClaimGateProps = {
  state: ClaimGateState;
  online: boolean;
  /** What the last refused action said about the connection (Reintentar, takeover, reopen offline). */
  notice: string | null;
  /** Events of this device still waiting to upload: the released banner only says everything is uploaded at zero. */
  pending: number;
  onRetry: () => void;
  onReopen: () => void;
  onTakeOver: () => void;
  /** The takeover dialog is open: the banner keeps explaining, but its entry to the dialog hides (one way in at a time). */
  takeoverOpen?: boolean;
};

const READ_ONLY_HINT = "Conéctate una vez para reservar este partido en este dispositivo";

const releasedText = (pending: number): string => {
  if (pending === 0) return "El partido ha terminado y todo está subido.";
  return pending === 1 ? "El partido ha terminado. Queda 1 evento por subir." : `El partido ha terminado. Quedan ${pending} eventos por subir.`;
};

/**
 * Why the recording controls are off and what the coach can do about it (LC10): the read-only banner of PD-2, the
 * takeover entry while another device holds the match, «Volver a abrir para corregir» after the release (MRC-8).
 * The log, the score, the minutes and the report stay on screen in every one of these states (S70.1).
 */
export function ClaimGate({ state, online, notice, pending, onRetry, onReopen, onTakeOver, takeoverOpen = false }: ClaimGateProps) {
  const note = notice === null ? null : <p className="type-label text-ink-2">{notice}</p>;

  switch (state.kind) {
    case "opening":
    case "held":
      return null;
    case "claiming":
      return (
        <p role="status" className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
          Reservando el partido en este dispositivo…
        </p>
      );
    case "read-only":
      return (
        <div role="alert" className="flex flex-col gap-2 border-l-4 border-magnet bg-board-2 px-3 py-2">
          <p className="type-body font-bold">{state.message ?? READ_ONLY_HINT}</p>
          <ActionButton tone="outline" label="Reintentar" onPress={onRetry} />
          {note}
        </div>
      );
    case "held-by-other":
      return (
        <div role="alert" className="flex flex-col gap-2 border-l-4 border-magnet bg-board-2 px-3 py-2">
          <p className="type-body font-bold">Otro dispositivo está registrando este partido.</p>
          {online ? (
            state.holder === null || takeoverOpen ? null : <ActionButton tone="outline" label="Tomar el relevo" onPress={onTakeOver} />
          ) : (
            <p className="type-body">Sin conexión: para tomar el relevo hace falta conexión.</p>
          )}
          {note}
        </div>
      );
    case "released":
      return (
        <div role="status" className="flex flex-col gap-2 border-l-4 border-line-strong bg-board-2 px-3 py-2">
          <p className="type-body font-bold">{releasedText(pending)}</p>
          <ActionButton tone="outline" label="Volver a abrir para corregir" onPress={onReopen} />
          {note}
        </div>
      );
  }
}
