"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { discardRejectedEvent } from "@/application/match/discard-rejected-event";
import type { LocalEventLog } from "@/application/match/local-log";
import { createSyncEngine, type SyncEngine, type SyncEngineState, type SyncTimers } from "@/application/match/sync-engine";
import { syncPendingEvents, type SyncResult, type SyncTransport } from "@/application/match/sync-pending-events";
import type { MatchId } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import { syncChip, type SyncChip } from "./sync-chip";
import { createActionTransport } from "./sync-transport";

interface Options {
  readonly teamId: string;
  readonly matchId: string;
  /** The match's frozen format: the cycle needs it to know when the match is over. */
  readonly format: MatchFormat;
  /** The device log, once it is open; the hook does nothing before. */
  readonly store: LocalEventLog | null;
  /** Defaults to the Server Actions; tests inject a fake server. */
  readonly transport?: SyncTransport;
  readonly now?: () => number;
  readonly timers?: SyncTimers;
  /** The log changed under the console (a run adopted or rewrote rows, or a row was discarded): re-read it. */
  readonly onLogChanged?: (result: SyncResult | null) => void;
}

export interface EventSync {
  readonly state: SyncEngineState;
  readonly chip: SyncChip;
  /** Rows waiting to upload for this match; orphans are not counted (ES-9). */
  readonly pending: number;
  readonly online: boolean;
  /** Call after a local append: recounts the queue and triggers an upload without waiting for it (S12). */
  notifyRecorded(): void;
  /** "Reintentar" on a rejection stall (ES-4). */
  retry(): void;
  /** "Descartar este evento": deletes the stalled head, then resumes (ES-4.1). */
  discard(): Promise<void>;
  /** A claim was granted or taken over: leave `claim-lost` and upload under the new epoch. */
  claimChanged(): void;
}

/** The browser's connectivity as an external store: the `online` and `offline` events (server render says online). */
function subscribeConnectivity(notify: () => void): () => void {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}
const isBrowserOnline = (): boolean => navigator.onLine;
const serverOnline = (): boolean => true;

const windowTimers: SyncTimers = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * The console's upload queue (ES-5, ES-6, ES-9): wires the framework-free sync engine to the browser. The engine
 * runs on mount, on the `online` event, after each local append and when the page becomes visible again; it is
 * serial, backs off on transient failures and ignores automatic triggers while stalled or after the claim was lost.
 * Nothing here is awaited by recording (R4.17): a failure only changes the chip.
 */
export function useEventSync({ teamId, matchId, format, store, transport, now = Date.now, timers = windowTimers, onLogChanged }: Options): EventSync {
  const [state, setState] = useState<SyncEngineState>({ kind: "idle" });
  const [pending, setPending] = useState(0);
  const online = useSyncExternalStore(subscribeConnectivity, isBrowserOnline, serverOnline);
  const engineRef = useRef<SyncEngine | null>(null);
  const stateRef = useRef<SyncEngineState>(state);
  const latest = useRef({ format, transport, now, timers, onLogChanged });
  useEffect(() => {
    latest.current = { format, transport, now, timers, onLogChanged };
  });

  const recount = useCallback(async (): Promise<void> => {
    if (store !== null) setPending(await store.pendingCount(matchId as MatchId));
  }, [store, matchId]);

  useEffect(() => {
    if (store === null) return;
    const wire = latest.current.transport ?? createActionTransport(teamId);
    const engine = createSyncEngine({
      run: (options) => syncPendingEvents({ log: store, transport: wire, now: latest.current.now, format: latest.current.format }, matchId, options),
      isOnline: () => navigator.onLine,
      timers: { set: (fn, ms) => latest.current.timers.set(fn, ms), clear: (handle) => latest.current.timers.clear(handle) },
      onSettled: (result) => {
        void store.pendingCount(matchId as MatchId).then(setPending);
        latest.current.onLogChanged?.(result);
      },
    });
    engineRef.current = engine;
    const unsubscribe = engine.subscribe((next) => {
      stateRef.current = next;
      setState(next);
    });

    const handleOnline = (): void => engine.online();
    const handleVisibility = (): void => {
      if (document.visibilityState === "visible") engine.kick();
    };
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    void store.pendingCount(matchId as MatchId).then(setPending);
    engine.kick();

    return () => {
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      unsubscribe();
      engine.dispose();
      engineRef.current = null;
    };
  }, [store, teamId, matchId]);

  const notifyRecorded = useCallback(() => {
    void recount();
    engineRef.current?.kick();
  }, [recount]);

  const retry = useCallback(() => engineRef.current?.retry(), []);

  const claimChanged = useCallback(() => {
    void recount();
    engineRef.current?.claimChanged();
  }, [recount]);

  const discard = useCallback(async () => {
    const current = stateRef.current;
    if (store === null || current.kind !== "stalled") return;
    const discarded = await discardRejectedEvent(store, matchId as MatchId, current.eventId);
    await recount();
    if (!discarded.ok) return;
    latest.current.onLogChanged?.(null);
    engineRef.current?.retry();
  }, [store, matchId, recount]);

  return { state, chip: syncChip({ online, pending, state }), pending, online, notifyRecorded, retry, discard, claimChanged };
}
