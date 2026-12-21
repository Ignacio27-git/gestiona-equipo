"use server";

import { redirect } from "next/navigation";

import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import { parseRecordingFence } from "@/application/match/parse-fence";
import type { PushOutcome } from "@/application/match/push-events";
import type { ClaimResponse } from "@/application/match/recording-claim";
import type { LiveFailure } from "@/application/match/live-ports";
import type { RecordedEvent } from "@/domain/match";
import {
  claimRecordingAs,
  pushEventsAs,
  recordLiveEventAs,
  releaseRecordingAs,
  takeOverRecordingAs,
} from "@/composition";

import { errorForCode, failureCode, pushReasonCode, type ErrorCode } from "@/app/equipos/[teamId]/_messages";

/**
 * What the console gets back for one event: the fresh log to re-project, or a closed error. `retryable` is true only
 * when nothing is known to have failed for good (the store was unavailable): sending the SAME event again is safe
 * because the append is idempotent by event id (R4.17).
 */
export type LiveActionResult =
  | { readonly ok: true; readonly log: readonly RecordedEvent[] }
  | { readonly ok: false; readonly code: ErrorCode; readonly message: string; readonly retryable: boolean };

/** A closed refusal: a code, its Spanish text and whether sending the same thing again is safe. */
type Refusal = Extract<LiveActionResult, { ok: false }>;

const refusal = (code: ErrorCode, retryable: boolean): Refusal => ({
  ok: false,
  code,
  message: errorForCode(code) ?? "",
  retryable,
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Appends exactly one event of a live match (R1.4). Thin by design: it forwards the three known fields and the
 * application layer parses, authorizes and validates. No redirect and no revalidation, so the console keeps its
 * state; Next dispatches Server Actions one at a time, which keeps the order of taps.
 */
export async function recordLiveEventAction(input: {
  teamId: unknown;
  matchId: unknown;
  event: unknown;
  /** The device's claim token (`{deviceId, epoch}`); absent for a match nobody claimed (S47.2). */
  fence?: unknown;
}): Promise<LiveActionResult> {
  if (!isRecord(input)) return refusal("datos-invalidos", false);
  const fence = parseRecordingFence(input.fence);
  if (!fence.ok) return refusal("datos-invalidos", false);
  let result;
  try {
    result = await recordLiveEventAs({
      teamId: input.teamId,
      matchId: input.matchId,
      event: input.event,
      ...(fence.value === null ? {} : { fence: fence.value }),
    });
  } catch {
    return refusal("no-disponible", true);
  }
  if (result.ok) return { ok: true, log: result.value.log };
  if (result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  return refusal(failureCode(result.error), result.error.kind === "unavailable");
}

const refusalOf = (failure: LiveFailure): Refusal => refusal(failureCode(failure), failure.kind === "unavailable");
const UNAVAILABLE = (): Refusal => refusal("no-disponible", true);
const MALFORMED = (): Refusal => refusal("datos-invalidos", false);

/** One outcome as the client receives it: a rejection also carries its Spanish text. */
export type PushOutcomeWire = Exclude<PushOutcome, { status: "rejected" }> | (Extract<PushOutcome, { status: "rejected" }> & { readonly message: string });

const toWire = (outcome: PushOutcome): PushOutcomeWire =>
  outcome.status === "rejected" ? { ...outcome, message: errorForCode(pushReasonCode(outcome.reason)) ?? "" } : outcome;

export type PushActionResult =
  | { readonly ok: true; readonly results: readonly PushOutcomeWire[]; readonly log: readonly RecordedEvent[] | null }
  | Refusal;

/**
 * Uploads a batch of at most 50 pending events of one match, in order, in one round trip (ES-1). Thin like the record
 * action: the application layer authorizes, validates and checks the claim token. It NEVER redirects: an expired
 * session comes back as `session-expired` outcomes so the device keeps its rows and shows a link to sign in (S9.3).
 * Whole-request problems (a malformed call, a thrown error) are a closed refusal the client treats as transient.
 */
export async function pushEventsAction(input: { teamId: unknown; matchId: unknown; events: unknown; fence?: unknown }): Promise<PushActionResult> {
  if (!isRecord(input) || !Array.isArray(input.events)) return MALFORMED();
  const fence = parseRecordingFence(input.fence);
  if (!fence.ok) return MALFORMED();
  try {
    const batch = await pushEventsAs({
      teamId: input.teamId,
      matchId: input.matchId,
      events: input.events,
      ...(fence.value === null ? {} : { fence: fence.value }),
    });
    return { ok: true, results: batch.results.map(toWire), log: batch.log };
  } catch {
    return UNAVAILABLE();
  }
}

export type ClaimActionResult = { readonly ok: true; readonly claim: ClaimResponse } | Refusal;

/** Opening /directo online: takes this device's claim of the match, or says who holds it (MRC-2). */
export async function claimRecordingAction(input: { teamId: unknown; matchId: unknown; deviceId: unknown }): Promise<ClaimActionResult> {
  if (!isRecord(input)) return MALFORMED();
  try {
    const result = await claimRecordingAs({ teamId: input.teamId, matchId: input.matchId, deviceId: input.deviceId });
    return result.ok ? { ok: true, claim: result.value } : refusalOf(result.error);
  } catch {
    return UNAVAILABLE();
  }
}

export type TakeOverActionResult = { readonly ok: true; readonly epoch: number } | Refusal;

/**
 * Takes the claim over after the coach confirmed (MRC-4). `partido-reservado` means the epoch moved since the dialog
 * was shown: the client re-reads the claim and asks again (S43.2).
 */
export async function takeOverRecordingAction(input: {
  teamId: unknown;
  matchId: unknown;
  deviceId: unknown;
  expectedEpoch: unknown;
}): Promise<TakeOverActionResult> {
  if (!isRecord(input)) return MALFORMED();
  try {
    const result = await takeOverRecordingAs({
      teamId: input.teamId,
      matchId: input.matchId,
      deviceId: input.deviceId,
      expectedEpoch: input.expectedEpoch,
    });
    return result.ok ? { ok: true, epoch: result.value.epoch } : refusalOf(result.error);
  } catch {
    return UNAVAILABLE();
  }
}

export type ReleaseActionResult = { readonly ok: true } | Refusal;

/** Gives the claim up once the match has ended and everything is uploaded (MRC-7). */
export async function releaseRecordingAction(input: { teamId: unknown; matchId: unknown; deviceId: unknown; epoch: unknown }): Promise<ReleaseActionResult> {
  if (!isRecord(input)) return MALFORMED();
  try {
    const result = await releaseRecordingAs({ teamId: input.teamId, matchId: input.matchId, deviceId: input.deviceId, epoch: input.epoch });
    return result.ok ? { ok: true } : refusalOf(result.error);
  } catch {
    return UNAVAILABLE();
  }
}
