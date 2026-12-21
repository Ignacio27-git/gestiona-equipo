"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

import type { LocalEventLog } from "@/application/match/local-log";
import { planLeaveRelease, settleLeaveRelease } from "@/application/match/release-on-leave";
import type { RecordingFence } from "@/application/match/recording-claim";
import type { MatchFormat } from "@/domain/team";

import { createLeaveReleaseSender, type LeaveReleaseSender } from "./leave-release-transport";

interface Options {
  readonly teamId: string;
  readonly matchId: string;
  readonly format: MatchFormat;
  /** The device log, once it is open; nothing is released before. */
  readonly store: LocalEventLog | null;
  /** Changes whenever the log, the queue or the claim may have changed: the plan is computed again. */
  readonly replanKey: string;
  /** Defaults to the release route handler; tests inject a fake. */
  readonly sender?: LeaveReleaseSender;
  /** True while a recorded event is not yet stored on the device: never release then (S49.4). */
  readonly hold?: boolean;
  /** The page came back from the back-forward cache after a release was sent: the claim must be checked again. */
  readonly onRestored?: () => void;
}

export interface LeaveRelease {
  /** Forgets the plan at once (a row was just recorded); the next `replanKey` change computes it again. */
  invalidate(): void;
}

/**
 * Releases the claim when the coach leaves an ended, fully synced match (MRC-7, PD-8): on unmount (navigation away) and
 * on `pagehide` (closing). The decision cannot be asynchronous at that moment, so the hook keeps the answer of
 * `planLeaveRelease` up to date in a ref and only reads it when the coach leaves. Sending is fire and forget: nothing
 * here is awaited by the unmount or the unload (R4.17, S71.1); a failure just leaves the claim where it was, and it frees
 * when the device returns and leaves again or by takeover.
 */
export function useLeaveRelease({ teamId, matchId, format, store, replanKey, sender, hold = false, onRestored }: Options): LeaveRelease {
  const latest = useRef({ teamId, matchId, format, store, sender, hold, onRestored });
  useEffect(() => {
    latest.current = { teamId, matchId, format, store, sender, hold, onRestored };
  });
  const plan = useRef<RecordingFence | null>(null);
  const planned = useRef(0);
  const sent = useRef<RecordingFence | null>(null);

  const invalidate = useCallback(() => {
    planned.current += 1;
    plan.current = null;
  }, []);

  useEffect(() => {
    if (store === null) return;
    const id = ++planned.current;
    plan.current = null;
    void planLeaveRelease({ log: store, format: latest.current.format }, matchId).then((fence) => {
      if (planned.current === id) plan.current = fence;
    });
  }, [store, matchId, replanKey]);

  useEffect(() => {
    const leave = (unloading: boolean): void => {
      const { store: log, teamId: team, matchId: match, format: shape, sender: send, hold: held } = latest.current;
      const fence = plan.current;
      if (log === null || fence === null || held || sent.current !== null) return;
      sent.current = fence;
      plan.current = null;
      try {
        void (send ?? createLeaveReleaseSender(team))(match, fence, { unloading })
          .then((answer) => settleLeaveRelease({ log, format: shape }, match, fence, answer))
          .catch(() => undefined);
      } catch {
        // Best effort: a release that could not even be sent leaves the claim where it was.
      }
    };
    const restored = (event: Event): void => {
      if (!(event as PageTransitionEvent).persisted || sent.current === null) return;
      sent.current = null;
      latest.current.onRestored?.();
    };
    const onPageHide = (): void => leave(true);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", restored);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", restored);
      leave(false);
    };
  }, []);

  return useMemo(() => ({ invalidate }), [invalidate]);
}
