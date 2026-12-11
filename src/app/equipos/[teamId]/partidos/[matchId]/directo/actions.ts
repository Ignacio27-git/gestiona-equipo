"use server";

import { redirect } from "next/navigation";

import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import type { RecordedEvent } from "@/domain/match";
import { recordLiveEventAs } from "@/composition";

import { errorForCode, failureCode, type ErrorCode } from "@/app/equipos/[teamId]/_messages";

/**
 * What the console gets back for one event: the fresh log to re-project, or a closed error. `retryable` is true only
 * when nothing is known to have failed for good (the store was unavailable): sending the SAME event again is safe
 * because the append is idempotent by event id (R4.17).
 */
export type LiveActionResult =
  | { readonly ok: true; readonly log: readonly RecordedEvent[] }
  | { readonly ok: false; readonly code: ErrorCode; readonly message: string; readonly retryable: boolean };

const refusal = (code: ErrorCode, retryable: boolean): LiveActionResult => ({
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
export async function recordLiveEventAction(input: { teamId: unknown; matchId: unknown; event: unknown }): Promise<LiveActionResult> {
  if (!isRecord(input)) return refusal("datos-invalidos", false);
  let result;
  try {
    result = await recordLiveEventAs({ teamId: input.teamId, matchId: input.matchId, event: input.event });
  } catch {
    return refusal("no-disponible", true);
  }
  if (result.ok) return { ok: true, log: result.value.log };
  if (result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  return refusal(failureCode(result.error), result.error.kind === "unavailable");
}
