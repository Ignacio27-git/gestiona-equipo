import type { MatchId } from "@/domain/match";

import { openLocalEventLog } from "./local-event-log";

/**
 * What the device still holds that the server does not (ES-11, ES-12): every read here is lazy and effect-only (call it
 * from an effect, never while rendering) and never throws, so a page that cannot open the device log simply shows
 * nothing about it. Pending rows will upload; orphans never do (MRC-5).
 */

/** Pending rows of one match, for the pending-upload notice of the lineup and report pages (S29-S31). Orphans do not count. */
export async function readMatchPending(matchId: string): Promise<number> {
  try {
    const { log } = await openLocalEventLog();
    return await log.pendingCount(matchId as MatchId);
  } catch {
    return 0;
  }
}

export interface DeviceUnsent {
  readonly pending: number;
  readonly orphans: number;
}

/** Everything on this device that has not reached the server, over every match: the sign-out warning (ES-11). */
export async function readDeviceUnsent(): Promise<DeviceUnsent> {
  try {
    const { log } = await openLocalEventLog();
    return { pending: await log.pendingCount(), orphans: await log.orphanCount() };
  } catch {
    return { pending: 0, orphans: 0 };
  }
}

export interface SignInPurgePlan {
  /** Pending rows that stay on the device and upload once the coach signs in and opens the match. */
  readonly pending: number;
  /** Orphans that go with the matches that have no pending row (PD-7). */
  readonly orphansToDelete: number;
}

/** What the /entrar purge is about to do, read before it deletes anything so the page can say it first (ES-11.1). */
export async function planSignInPurge(): Promise<SignInPurgePlan> {
  try {
    const { log } = await openLocalEventLog();
    const withPending = await log.listMatchesWithPending();
    const kept = new Set(withPending.map((entry) => entry.matchId));
    const orphansToDelete = (await log.orphanCounts()).filter((entry) => !kept.has(entry.matchId)).reduce((sum, entry) => sum + entry.orphans, 0);
    return { pending: withPending.reduce((sum, entry) => sum + entry.pending, 0), orphansToDelete };
  } catch {
    return { pending: 0, orphansToDelete: 0 };
  }
}

/** The /entrar purge (ES-11.1, PD-6): every match with no pending row loses its rows, claim and orphans; the rest is kept whole. */
export async function purgeMatchesWithoutPending(): Promise<void> {
  try {
    const { log } = await openLocalEventLog();
    await log.purgeMatchesWithoutPending();
  } catch {
    // Nothing to purge when the device log cannot be opened.
  }
}

/** The /directo mount purge (ES-10): other matches that ended, are released and have nothing pending. Never the mounted match. */
export async function purgeSettled(exceptMatchId: string): Promise<void> {
  try {
    const { log } = await openLocalEventLog();
    await log.purgeSettledMatches(exceptMatchId as MatchId);
  } catch {
    // The purge is housekeeping: a device that cannot open its log has nothing to purge.
  }
}
