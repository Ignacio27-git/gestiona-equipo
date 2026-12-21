"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import type { OrphanRecord } from "@/application/match/local-log";
import type { SyncTimers } from "@/application/match/sync-engine";
import type { SyncTransport } from "@/application/match/sync-pending-events";
import type { RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import type { ClaimTransport } from "./claim-transport";
import { useClaimGate, type ClaimChange } from "./use-claim-gate";
import { useEventSync } from "./use-event-sync";
import type { LeaveReleaseSender } from "./leave-release-transport";
import { useLeaveRelease } from "./use-leave-release";
import type { SyncChip } from "./sync-chip";
import { useLiveLog, type EventDraft } from "./use-live-log";

const CLAIM_LOST_CHIP: SyncChip = { kind: "error", cause: "claim-lost", canRetry: false, canDiscard: false };

/** Test seams: the fake servers and clocks of the two network-facing hooks. */
export interface RecordingSessionOverrides {
  readonly sync?: { readonly transport?: SyncTransport; readonly timers?: SyncTimers; readonly now?: () => number };
  readonly leave?: { readonly sender?: LeaveReleaseSender };
  readonly claims?: { readonly transport?: ClaimTransport; readonly timers?: SyncTimers; readonly now?: () => number; readonly claimTimeoutMs?: number };
}

interface Options {
  readonly teamId: string;
  readonly matchId: string;
  readonly format: MatchFormat;
  /** The server's log at render time; a later one (after a claim) is adopted by the rule of LES-11. */
  readonly initialLog: readonly RecordedEvent[];
  readonly overrides?: RecordingSessionOverrides;
}

/**
 * Everything the console needs to record, in one place: the device log (D-49), the upload queue (ES-5) and the claim gate
 * (LC10). They are wired so recording never waits for the network (R4.17): an upload is triggered after the row is
 * stored, never awaited; a claim answer only enables or disables the controls and re-reads the log. Recording is
 * refused here, not only disabled in the view, whenever this device does not hold the claim (MRC-8: recording never claims).
 */
export function useRecordingSession({ teamId, matchId, format, initialLog, overrides }: Options) {
  const router = useRouter();
  const live = useLiveLog({
    matchId,
    format,
    initialLog,
    onRecorded: () => {
      invalidateRef.current();
      notifyRef.current();
    },
  });
  const { store, refresh } = live;
  const [orphans, setOrphans] = useState<readonly OrphanRecord[]>([]);

  const notifyRef = useRef<() => void>(() => undefined);
  const resyncRef = useRef<() => Promise<void>>(async () => undefined);
  const invalidateRef = useRef<() => void>(() => undefined);
  const recheckRef = useRef<() => void>(() => undefined);

  const reloadOrphans = useCallback(async () => {
    if (store !== null) setOrphans(await store.listOrphans(matchId as Parameters<typeof store.listOrphans>[0]));
  }, [store, matchId]);
  useEffect(() => {
    if (store === null) return;
    let active = true;
    void store.listOrphans(matchId as Parameters<typeof store.listOrphans>[0]).then((rows) => {
      if (active) setOrphans(rows);
    });
    return () => {
      active = false;
    };
  }, [store, matchId]);

  const sync = useEventSync({
    teamId,
    matchId,
    store,
    ...overrides?.sync,
    onLogChanged: () => {
      void refresh();
      void reloadOrphans();
      void resyncRef.current();
    },
  });

  const gate = useClaimGate({
    teamId,
    matchId,
    store,
    online: sync.online,
    ...overrides?.claims,
    onChanged: (change: ClaimChange) => {
      void refresh();
      void reloadOrphans();
      sync.claimChanged();
      // The server's log may hold what other devices recorded meanwhile: ask the page for it, it is adopted as on open.
      if (change === "claimed") router.refresh();
    },
  });

  // Leaving an ended, synced match releases the claim (MRC-7, PD-8); the plan follows the log, the queue and the gate.
  const leave = useLeaveRelease({
    teamId,
    matchId,
    format,
    store,
    replanKey: `${live.log.length}:${sync.pending}:${gate.state.kind}:${sync.state.kind}`,
    hold: live.pending > 0,
    onRestored: () => recheckRef.current(),
    ...overrides?.leave,
  });

  useEffect(() => {
    notifyRef.current = sync.notifyRecorded;
    resyncRef.current = gate.resync;
    invalidateRef.current = leave.invalidate;
    recheckRef.current = gate.recheck;
  });

  const { record: recordLive } = live;
  const { canRecord } = gate;
  const record = useCallback(
    (draft: EventDraft) => {
      if (!canRecord) return;
      leave.invalidate();
      recordLive(draft);
    },
    [canRecord, recordLive, leave],
  );

  // A lost claim with rows orphaned is an error even while a slow push has not answered yet (MRC-5, S45).
  const chip: SyncChip = gate.state.kind === "held-by-other" && orphans.length > 0 ? CLAIM_LOST_CHIP : sync.chip;

  return { ...live, record, sync, gate, canRecord, orphans, chip };
}
