"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { openLocalEventLog } from "@/app/_local-store/local-event-log";
import { errorForCode, failureCode } from "@/app/equipos/[teamId]/_messages";
import type { LocalEventLog } from "@/application/match/local-log";
import { planSeed } from "@/application/match/local-log";
import { recordOfflineEvent } from "@/application/match/record-offline-event";
import type { MatchEvent, RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

/** An event as the coach makes it: everything but the id and instant, which are made at tap time. */
export type EventDraft = MatchEvent extends infer E ? (E extends MatchEvent ? Omit<E, "id" | "at"> : never) : never;

export interface LiveFailure {
  readonly message: string;
  /** True when trying the same event again is the right next step (the device could not write it). */
  readonly retryable: boolean;
}

interface Options {
  readonly matchId: string;
  /** The match's frozen format (D-37): the append-time rules need it. */
  readonly format: MatchFormat;
  /** The server's log at render time: it only seeds the device log (LC3), it never overrides it. */
  readonly initialLog: readonly RecordedEvent[];
  readonly newId?: () => string;
  readonly clock?: () => number;
  /** Called after each event reaches the device log: the console triggers an upload here, never awaited (S12). */
  readonly onRecorded?: () => void;
}

const UNSAVED: LiveFailure = { message: "No se ha podido guardar. Inténtalo de nuevo.", retryable: true };

const refusal = (failure: Parameters<typeof failureCode>[0]): LiveFailure => ({
  message: errorForCode(failureCode(failure)) ?? UNSAVED.message,
  retryable: false,
});

/**
 * The browser's copy of the match log, kept in the device's own store (D-49). Each user action becomes one event with
 * its id and instant made now (the tap instant is the truth; a retry stores the very same event, which the append
 * makes idempotent). Events show at once and are written one at a time in tap order; the network is never involved
 * (LC1). When the device log opens, the server log seeds it only where the device holds nothing of its own (LC3). A
 * refused event, or one the device could not write, is never dropped: it stays visible as pending with its failure
 * until the coach retries it or, when it was refused for good, discards it (R4.17).
 */
export function useLiveLog({ matchId, format, initialLog, newId = () => crypto.randomUUID(), clock = Date.now, onRecorded }: Options) {
  const [confirmed, setConfirmed] = useState<readonly RecordedEvent[]>(initialLog);
  const [queue, setQueue] = useState<readonly MatchEvent[]>([]);
  const [failure, setFailure] = useState<LiveFailure | null>(null);
  const [durable, setDurable] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [store, setStore] = useState<LocalEventLog | null>(null);
  const onRecordedRef = useRef(onRecorded);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
  });
  const storeRef = useRef<LocalEventLog | null>(null);
  const queueRef = useRef<MatchEvent[]>([]);
  const busy = useRef(false);
  const failed = useRef(false);
  const initialRef = useRef(initialLog);

  /** The sync trigger must never break recording: a throwing listener is ignored (R4.17). */
  const notifyRecorded = (): void => {
    try {
      onRecordedRef.current?.();
    } catch {
      // The upload is best effort; the event is already stored on the device.
    }
  };

  const pump = useCallback(async () => {
    const store = storeRef.current;
    if (store === null || busy.current) return;
    busy.current = true;
    try {
      while (queueRef.current.length > 0 && !failed.current) {
        const event = queueRef.current[0]!;
        try {
          const result = await recordOfflineEvent(store, matchId, format, event);
          if (!result.ok) {
            failed.current = true;
            setFailure(refusal(result.error));
            break;
          }
          queueRef.current = queueRef.current.slice(1);
          setConfirmed(await store.list(matchId));
          setQueue(queueRef.current);
          notifyRecorded();
        } catch {
          failed.current = true;
          setFailure(UNSAVED);
        }
      }
    } finally {
      busy.current = false;
    }
  }, [matchId, format]);

  const open = useCallback(
    () =>
      openLocalEventLog()
        .then(async (opened) => {
          const seeded = await opened.log.adopt(matchId, (local) => planSeed(local, initialRef.current));
          storeRef.current = opened.log;
          setStore(opened.log);
          setDurable(opened.durable);
          setConfirmed(seeded);
          setReady(true);
          await pump();
        })
        .catch(() => {
          failed.current = true;
          setFailure(UNSAVED);
        }),
    [matchId, pump],
  );

  useEffect(() => {
    // The device log opens in the browser only: the server render shows the server's log as it is.
    void open();
  }, [open]);

  const record = useCallback(
    (draft: EventDraft) => {
      if (failed.current) return;
      const event = { ...draft, id: newId(), at: clock() } as MatchEvent;
      queueRef.current = [...queueRef.current, event];
      setQueue(queueRef.current);
      void pump();
    },
    [clock, newId, pump],
  );

  const retry = useCallback(() => {
    failed.current = false;
    setFailure(null);
    void (storeRef.current === null ? open() : pump());
  }, [open, pump]);

  /** Re-reads the device log after something else changed it: a sync run rewrote rows, or rows became orphans. */
  const refresh = useCallback(async () => {
    const current = storeRef.current;
    if (current !== null) setConfirmed(await current.list(matchId));
  }, [matchId]);

  /**
   * Seeds from a newer server log with the same rule as opening (LES-11): rows still pending win; once none is, as
   * after a new claim that orphaned them, the server's later events are adopted. Orphans are never part of the log.
   */
  const adoptServerLog = useCallback(
    async (server: readonly RecordedEvent[]) => {
      const current = storeRef.current;
      if (current === null) return;
      setConfirmed(await current.adopt(matchId, (local) => planSeed(local, server)));
    },
    [matchId],
  );

  // A later server log (the page re-rendered after a claim) is adopted by the same rule as the first one (LES-11).
  const servedRef = useRef(initialLog);
  useEffect(() => {
    if (!ready || servedRef.current === initialLog) return;
    servedRef.current = initialLog;
    adoptServerLog(initialLog).catch(() => undefined);
  }, [initialLog, ready, adoptServerLog]);

  const discard = useCallback(() => {
    failed.current = false;
    queueRef.current = [];
    setQueue([]);
    setFailure(null);
  }, []);

  const log = useMemo<readonly RecordedEvent[]>(() => {
    const known = new Set(confirmed.map((event) => event.id));
    let sequence = confirmed.reduce((max, event) => Math.max(max, event.sequence), 0);
    const optimistic = queue.filter((event) => !known.has(event.id)).map((event) => ({ ...event, sequence: ++sequence }) as RecordedEvent);
    return optimistic.length === 0 ? confirmed : [...confirmed, ...optimistic];
  }, [confirmed, queue]);

  return { log, pending: queue.length, failure, durable, ready, store, record, retry, discard, refresh, adoptServerLog };
}
