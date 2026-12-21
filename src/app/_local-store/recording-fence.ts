import { openLocalEventLog } from "./local-event-log";

/** The claim token a write must carry (MRC-5): this device and the epoch it holds the match at. */
export interface RecordingFence {
  readonly deviceId: string;
  readonly epoch: number;
}

/**
 * The fence the lineup editor sends with its write (PD-4, S47.3): present only while this device's claim of the match is
 * `held`. A match this device never claimed, lost, or released has none, and the server decides: an unclaimed match
 * accepts a write without a token, a claimed one refuses it. Lazy and effect-only; it never throws.
 */
export async function readRecordingFence(matchId: string): Promise<RecordingFence | null> {
  try {
    const { log } = await openLocalEventLog();
    const claim = await log.getClaim(matchId);
    return claim !== null && claim.status === "held" ? { deviceId: claim.deviceId, epoch: claim.epoch } : null;
  } catch {
    return null;
  }
}
