import type { PermanentReason } from "./push-events";
import type { SyncOptions, SyncResult } from "./sync-pending-events";

/** First wait after a transient failure (ES-6); each further failure doubles it. */
export const BACKOFF_BASE_MS = 2_000;
/** The longest wait between two retries. */
export const BACKOFF_CAP_MS = 60_000;

/** The wait before retry number `attempt` (1 for the first retry): 2, 4, 8 ... seconds, capped at one minute. */
export function backoffDelayMs(attempt: number): number {
  return Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** (attempt - 1));
}

/**
 * What the upload queue of one match is doing. `backoff` and `session-expired` wait for their timer; `stalled` and
 * `claim-lost` wait for the coach (Reintentar / Descartar, or a new claim) and ignore every automatic trigger.
 */
export type SyncEngineState =
  | { readonly kind: "idle" }
  | { readonly kind: "pushing" }
  | { readonly kind: "offline" }
  | { readonly kind: "backoff"; readonly attempt: number }
  | { readonly kind: "session-expired"; readonly attempt: number }
  | { readonly kind: "stalled"; readonly eventId: string; readonly reason: PermanentReason; readonly message: string }
  | { readonly kind: "claim-lost" };

/** Timers as an input, so the tests drive time by hand and the engine never touches a global clock (D-04). */
export interface SyncTimers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface SyncEngineOptions {
  /** One upload cycle of the match (`syncPendingEvents` with its dependencies bound). */
  readonly run: (options: Required<SyncOptions>) => Promise<SyncResult>;
  readonly isOnline: () => boolean;
  readonly timers: SyncTimers;
  /** Called after every finished run, before the engine decides what comes next: the console refreshes its log here. */
  readonly onSettled?: (result: SyncResult) => void;
}

export interface SyncEngine {
  state(): SyncEngineState;
  /** Calls `listener` on every state change; returns the unsubscribe function. */
  subscribe(listener: (state: SyncEngineState) => void): () => void;
  /** An automatic trigger: mount, a locally recorded event, the page becoming visible (ES-5). Never awaited. */
  kick(): void;
  /** The `online` event: forgets the backoff and runs now (ES-6). */
  online(): void;
  /** "Reintentar" on a rejection stall, also after "Descartar": leaves the stall and runs. */
  retry(): void;
  /** A new claim started a fresh epoch with an empty queue: leaves `claim-lost` (or a stall) and runs. */
  claimChanged(): void;
  /** Resolves when no run is in flight (a trigger that arrived during it has been served too). */
  whenIdle(): Promise<void>;
  /** Cancels the timer; every later trigger does nothing. */
  dispose(): void;
}

const IDLE: SyncEngineState = { kind: "idle" };
const TRANSIENT_FAILURE: SyncResult = { kind: "transient", reason: "unavailable", releaseOwed: false };

/**
 * The serial pump of one match's upload queue (ES-5, ES-6, ES-9). Runs never overlap: a trigger during a run sets a
 * dirty flag and yields at most one follow-up. A transient failure waits `backoffDelayMs`, reset by a success or the
 * `online` event; the other triggers wait for that timer. A permanent rejection (`stalled`) or a lost claim ends the
 * automatic runs until the coach acts. It never reads the network or the clock itself.
 */
export function createSyncEngine({ run, isOnline, timers, onSettled }: SyncEngineOptions): SyncEngine {
  let state: SyncEngineState = IDLE;
  let attempt = 0;
  let releaseOwed = false;
  let dirty = false;
  let disposed = false;
  let busy = false;
  let running: Promise<void> = Promise.resolve();
  let timer: unknown = null;
  const listeners = new Set<(state: SyncEngineState) => void>();

  const set = (next: SyncEngineState): void => {
    state = next;
    for (const listener of listeners) listener(next);
  };
  const clearTimer = (): void => {
    if (timer !== null) timers.clear(timer);
    timer = null;
  };
  const waitsForCoach = (): boolean => state.kind === "stalled" || state.kind === "claim-lost";

  /** Records how a run ended; true when the next run may follow at once (nothing is waiting for a timer or the coach). */
  function settle(result: SyncResult): boolean {
    switch (result.kind) {
      case "idle":
      case "no-claim":
      case "synced":
        attempt = 0;
        releaseOwed = false;
        set(IDLE);
        return true;
      case "stalled":
        attempt = 0;
        releaseOwed = false;
        set({ kind: "stalled", eventId: result.eventId, reason: result.reason, message: result.message });
        return false;
      case "claim-lost":
        attempt = 0;
        releaseOwed = false;
        set({ kind: "claim-lost" });
        return false;
      case "transient": {
        attempt += 1;
        releaseOwed = result.releaseOwed;
        set(result.reason === "session-expired" ? { kind: "session-expired", attempt } : { kind: "backoff", attempt });
        timer = timers.set(() => {
          timer = null;
          start();
        }, backoffDelayMs(attempt));
        return false;
      }
    }
  }

  /** Runs until nothing is dirty. `busy` drops in the `finally`, in the same tick the last decision is made. */
  async function cycle(): Promise<void> {
    try {
      do {
        dirty = false;
        if (!isOnline()) {
          set({ kind: "offline" });
          return;
        }
        set({ kind: "pushing" });
        let result: SyncResult;
        try {
          result = await run({ releaseOwed });
        } catch {
          result = TRANSIENT_FAILURE;
        }
        onSettled?.(result);
        if (!settle(result)) return;
      } while (dirty && !disposed);
    } finally {
      busy = false;
    }
  }

  function start(): void {
    if (disposed) return;
    if (busy) {
      dirty = true;
      return;
    }
    busy = true;
    running = cycle();
  }

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    kick() {
      if (disposed || waitsForCoach()) return;
      if (!busy && timer !== null) return;
      start();
    },
    online() {
      if (disposed || waitsForCoach()) return;
      attempt = 0;
      clearTimer();
      start();
    },
    retry() {
      if (disposed || state.kind !== "stalled") return;
      attempt = 0;
      set(IDLE);
      start();
    },
    claimChanged() {
      if (disposed) return;
      clearTimer();
      attempt = 0;
      releaseOwed = false;
      if (waitsForCoach()) set(IDLE);
      start();
    },
    whenIdle: () => running,
    dispose() {
      disposed = true;
      clearTimer();
      listeners.clear();
    },
  };
}
