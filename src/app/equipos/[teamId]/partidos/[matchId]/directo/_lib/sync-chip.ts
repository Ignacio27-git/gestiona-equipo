import type { SyncEngineState } from "@/application/match/sync-engine";

/**
 * What the console's sync chip says (ES-9, LC9). `pending` counts the upload queue only: orphans are not in it
 * (MRC-5), so the caller passes the count of `pendingCount(matchId)`.
 */
export type SyncChip =
  | { readonly kind: "synced" }
  | { readonly kind: "pending"; readonly pending: number; /** True when the session expired: offer the link to /entrar (S9.3). */ readonly sessionExpired: boolean }
  | { readonly kind: "offline"; readonly pending: number }
  | {
      readonly kind: "error";
      readonly cause: "stalled";
      readonly eventId: string;
      readonly message: string;
      readonly canRetry: true;
      readonly canDiscard: true;
    }
  | { readonly kind: "error"; readonly cause: "claim-lost"; readonly canRetry: false; readonly canDiscard: false };

export interface SyncChipInput {
  readonly online: boolean;
  readonly pending: number;
  readonly state: SyncEngineState;
}

/**
 * The chip's state, in the priority of ES-9: error (a rejection stall or a lost claim), then offline, then pending(n),
 * then synced. A transient failure or an expired session is never an error. Pure.
 */
export function syncChip({ online, pending, state }: SyncChipInput): SyncChip {
  if (state.kind === "stalled") {
    return { kind: "error", cause: "stalled", eventId: state.eventId, message: state.message, canRetry: true, canDiscard: true };
  }
  if (state.kind === "claim-lost") return { kind: "error", cause: "claim-lost", canRetry: false, canDiscard: false };
  if (!online || state.kind === "offline") return { kind: "offline", pending };
  if (pending > 0) return { kind: "pending", pending, sessionExpired: state.kind === "session-expired" };
  return { kind: "synced" };
}
