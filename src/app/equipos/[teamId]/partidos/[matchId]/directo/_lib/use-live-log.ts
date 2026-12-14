"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import type { LiveActionResult } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import type { MatchEvent, RecordedEvent } from "@/domain/match";

/** An event as the coach makes it: everything but the id and instant, which are made at tap time. */
export type EventDraft = MatchEvent extends infer E ? (E extends MatchEvent ? Omit<E, "id" | "at"> : never) : never;

export interface LiveFailure {
  readonly message: string;
  /** True when sending the same event again is the right next step (the store was unreachable). */
  readonly retryable: boolean;
}

type Send = (input: { teamId: string; matchId: string; event: MatchEvent }) => Promise<LiveActionResult>;

interface Options {
  readonly teamId: string;
  readonly matchId: string;
  readonly initialLog: readonly RecordedEvent[];
  readonly send: Send;
  readonly newId?: () => string;
  readonly clock?: () => number;
}

const UNREACHABLE: LiveFailure = { message: "No se ha podido guardar. Inténtalo de nuevo.", retryable: true };

/**
 * The browser's copy of the match log. Each user action becomes one event with its id and instant made now (the tap
 * instant is the truth; a retry resends the very same event, which the append makes idempotent, R1.3). Events show
 * at once and are sent one at a time in tap order. A failed send is never dropped: it stays visible as pending with
 * its failure until the coach retries it or, when the server refused it for good, discards it (R4.17).
 */
export function useLiveLog({ teamId, matchId, initialLog, send, newId = () => crypto.randomUUID(), clock = Date.now }: Options) {
  const [confirmed, setConfirmed] = useState<readonly RecordedEvent[]>(initialLog);
  const [queue, setQueue] = useState<readonly MatchEvent[]>([]);
  const [failure, setFailure] = useState<LiveFailure | null>(null);
  const queueRef = useRef<MatchEvent[]>([]);
  const busy = useRef(false);
  const failed = useRef(false);

  const pump = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      while (queueRef.current.length > 0 && !failed.current) {
        const event = queueRef.current[0]!;
        let result: LiveActionResult;
        try {
          result = await send({ teamId, matchId, event });
        } catch {
          result = { ok: false, code: "no-disponible", message: UNREACHABLE.message, retryable: true };
        }
        if (result.ok) {
          queueRef.current = queueRef.current.slice(1);
          setConfirmed(result.log);
          setQueue(queueRef.current);
        } else {
          failed.current = true;
          setFailure({ message: result.message, retryable: result.retryable });
        }
      }
    } finally {
      busy.current = false;
    }
  }, [send, teamId, matchId]);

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
    void pump();
  }, [pump]);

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

  return { log, pending: queue.length, failure, record, retry, discard };
}
