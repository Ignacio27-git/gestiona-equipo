import type { ClaimResponse } from "@/application/match/recording-claim";

import { claimRecordingAction, takeOverRecordingAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";

/** Why a claim call did not answer: the network or server (retry later), the session, or a refusal with its Spanish text. */
export type ClaimFailure =
  | { readonly ok: false; readonly reason: "unavailable" | "session-expired"; readonly message: string }
  | { readonly ok: false; readonly reason: "refused"; readonly message: string };

export type ClaimTransportResult = { readonly ok: true; readonly response: ClaimResponse } | ClaimFailure;

/** A takeover also fails when the epoch the coach saw is no longer the current one (S43.2). */
export type TakeOverTransportResult =
  | { readonly ok: true; readonly epoch: number }
  | ClaimFailure
  | { readonly ok: false; readonly reason: "epoch-moved"; readonly message: string };

/**
 * The network side of the claim gate (MRC-2, MRC-4), behind a port so the hook stays testable: the console wires it to
 * the Server Actions, tests to a fake server. Implementations may throw; the gate treats that as unavailable.
 */
export interface ClaimTransport {
  claim(matchId: string, deviceId: string): Promise<ClaimTransportResult>;
  takeOver(matchId: string, deviceId: string, expectedEpoch: number): Promise<TakeOverTransportResult>;
}

function failureOf(code: string, message: string): ClaimFailure {
  if (code === "sin-sesion") return { ok: false, reason: "session-expired", message };
  if (code === "no-disponible") return { ok: false, reason: "unavailable", message };
  return { ok: false, reason: "refused", message };
}

export function createClaimTransport(teamId: string): ClaimTransport {
  return {
    async claim(matchId, deviceId) {
      const answer = await claimRecordingAction({ teamId, matchId, deviceId });
      return answer.ok ? { ok: true, response: answer.claim } : failureOf(answer.code, answer.message);
    },
    async takeOver(matchId, deviceId, expectedEpoch) {
      const answer = await takeOverRecordingAction({ teamId, matchId, deviceId, expectedEpoch });
      if (answer.ok) return { ok: true, epoch: answer.epoch };
      if (answer.code === "partido-reservado") return { ok: false, reason: "epoch-moved", message: answer.message };
      return failureOf(answer.code, answer.message);
    },
  };
}
