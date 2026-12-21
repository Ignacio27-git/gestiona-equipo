import { projectMatch } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import { isMatchOver } from "./live-view";
import type { LocalEventLog } from "./local-log";
import type { TransientReason } from "./push-events";
import type { RecordingFence } from "./recording-claim";

/** What the server answers to a release (MRC-7). */
export type ReleaseTransportResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "claim-lost" | "not-over" | TransientReason };

export interface LeaveReleaseDeps {
  readonly log: LocalEventLog;
  /** The match's frozen format: it decides whether the local log says the match is over. */
  readonly format: MatchFormat;
}

/** Whether the device's own log says the match is over (the same fold the server release use case applies). */
async function matchIsOver(log: LocalEventLog, matchId: string, format: MatchFormat): Promise<boolean> {
  const events = await log.list(matchId as Parameters<LocalEventLog["list"]>[0]);
  const projected = projectMatch(events, format, events.reduce((latest, event) => Math.max(latest, event.at), 0));
  return projected.ok && isMatchOver(projected.value.clock.state, projected.value.clock.period, format);
}

/**
 * Whether leaving the console should release the claim, and with which token (MRC-7, PD-8): only when this device
 * holds the claim, the match is over and no row is pending (orphans never upload, so they do not count). It never
 * throws: a log that cannot be read means "do not release". The console keeps the answer up to date so the release can
 * be sent synchronously when the page unloads.
 */
export async function planLeaveRelease(deps: LeaveReleaseDeps, matchId: string): Promise<RecordingFence | null> {
  try {
    const claim = await deps.log.getClaim(matchId);
    if (claim === null || claim.status !== "held") return null;
    if ((await deps.log.pendingCount(matchId as Parameters<LocalEventLog["pendingCount"]>[0])) > 0) return null;
    if (!(await matchIsOver(deps.log, matchId, deps.format))) return null;
    return { deviceId: claim.deviceId, epoch: claim.epoch };
  } catch {
    return null;
  }
}

/** How a release on leaving ended for the device: its local claim is now released, or untouched. */
export type LeaveReleaseOutcome = "released" | "kept";

/**
 * Applies the server's answer to the device's own claim, when the page is still alive to hear it. Only a confirmed
 * release changes the local claim. Any failure keeps it, on the device and on the server: it frees when the device
 * reopens /directo and leaves again, or by takeover (best effort, no timer). A refused token (`claim-lost`: another
 * device took over, or a second tab already released) is not acted on either: the device is leaving, and the claim
 * check of its next open learns the truth and applies the orphan rule (MRC-5).
 */
export async function settleLeaveRelease(
  deps: LeaveReleaseDeps,
  matchId: string,
  fence: RecordingFence,
  answer: ReleaseTransportResult,
): Promise<LeaveReleaseOutcome> {
  try {
    const claim = await deps.log.getClaim(matchId);
    if (claim === null || claim.status !== "held" || claim.epoch !== fence.epoch || claim.deviceId !== fence.deviceId) return "kept";
    if (!answer.ok) return "kept";
    await deps.log.setClaim({ ...claim, status: "released" });
    return "released";
  } catch {
    return "kept";
  }
}
