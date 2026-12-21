"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { LocalEventLog } from "@/application/match/local-log";
import { applyClaimResponse } from "@/application/match/recording-claim";
import type { SyncTimers } from "@/application/match/sync-engine";

import type { Holder } from "./claim-holder";
import { createClaimTransport, type ClaimFailure, type ClaimTransport, type ClaimTransportResult, type TakeOverTransportResult } from "./claim-transport";

/** How long the console waits for the claim before it falls back to the read-only state (S37.1). */
export const CLAIM_TIMEOUT_MS = 8_000;

/**
 * Whether this device may record (LC10, MRC-2 to MRC-8). Only `held` enables the controls.
 * - `opening`: the device log is not open yet, so the claim is not known.
 * - `claiming`: online, claim in flight; short (8 s at most).
 * - `read-only`: no held claim and the claim could not be taken (offline, timeout, refusal): log, score, minutes and PDF stay.
 * - `held-by-other`: another device holds it, or this one lost it; `holder` is what the server told, null until asked.
 * - `released`: the console saw its own claim released (another tab of this device left the ended match); only
 *   «Volver a abrir para corregir» claims again. An ended match with the console open stays `held` (PD-8).
 */
export type ClaimGateState =
  | { readonly kind: "opening" }
  | { readonly kind: "held" }
  | { readonly kind: "claiming" }
  | { readonly kind: "read-only"; readonly cause: "offline" | "timeout" | "unavailable" | "session-expired" | "refused"; readonly message: string | null }
  | { readonly kind: "held-by-other"; readonly holder: Holder | null }
  | { readonly kind: "released" };

/** The takeover confirmation (MRC-4): who holds the match, and whether it is being sent or just got refreshed (S43.2). */
export interface TakeoverView {
  readonly holder: Holder;
  readonly busy: boolean;
  /** True when the epoch moved under the dialog and the data shown is the fresh one. */
  readonly refreshed: boolean;
  readonly error: string | null;
}

/** What the claim changed under the console: a new claim of this device, or the loss of the one it held. */
export type ClaimChange = "claimed" | "lost";

interface Options {
  readonly teamId: string;
  readonly matchId: string;
  /** The device log, once it is open; the gate stays `opening` before. */
  readonly store: LocalEventLog | null;
  readonly online: boolean;
  /** Defaults to the Server Actions; tests inject a fake server. */
  readonly transport?: ClaimTransport;
  readonly now?: () => number;
  readonly timers?: SyncTimers;
  readonly claimTimeoutMs?: number;
  /** A claim was granted or taken over, or the held one was lost: the console re-reads its log and the upload queue reacts. */
  readonly onChanged?: (change: ClaimChange) => void;
}

export interface ClaimGate {
  readonly state: ClaimGateState;
  /** The only state that enables the recording controls. */
  readonly canRecord: boolean;
  /** A short message about the last thing refused for lack of a connection; null when there is none. */
  readonly notice: string | null;
  readonly takeover: TakeoverView | null;
  /** «Reintentar» in the read-only banner: offline it only says so (S38.1), online it runs the claim (S38.3). */
  retry(): void;
  /** «Volver a abrir para corregir» (MRC-8): the same claim as opening /directo online. */
  reopen(): void;
  openTakeover(): void;
  confirmTakeover(): Promise<void>;
  cancelTakeover(): void;
  /** Asks the server again in the background (a page restored from the back-forward cache): a release sent when it left shows as a new claim. */
  recheck(): void;
  /**
   * Re-reads the device's own claim after an upload cycle, and when the window gets the focus or the tab becomes visible:
   * a release (another tab of this device left the ended match) or a loss found by a push changes the gate.
   */
  resync(): Promise<void>;
}

const OFFLINE_RETRY = "Sin conexión: no se puede reservar el partido todavía.";
const OFFLINE_REOPEN = "Sin conexión: para volver a abrir el partido hace falta conexión.";
const OFFLINE_TAKEOVER = "Sin conexión: para tomar el relevo hace falta conexión.";
const TAKEOVER_FAILED = "No se ha podido tomar el relevo. Inténtalo de nuevo.";

const HELD: ClaimGateState = { kind: "held" };
const windowTimers: SyncTimers = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

type Fallback = (failure: ClaimFailure | { readonly reason: "timeout"; readonly message: string }) => ClaimGateState;

/** Where an open that could not claim ends: read-only, with the reason (PD-2). */
const readOnly: Fallback = (failure) => ({
  kind: "read-only",
  cause: failure.reason,
  message: failure.reason === "refused" || failure.reason === "session-expired" ? failure.message : null,
});
const backToReleased: Fallback = () => ({ kind: "released" });

const unavailable = (): ClaimFailure => ({ ok: false, reason: "unavailable", message: "" });

/**
 * The claim gate of the console (LC10, MRC-2 to MRC-8, PD-1, PD-2). The device's own claim decides first and never
 * waits for the network: a held claim records at once (a background check may then orphan the rows if another device
 * took over, MRC-5). Without one, opening online claims (8 s, then read-only); offline the console is read-only until
 * the connection returns, then the claim runs by itself. Recording never claims (MRC-8): only opening, «Reintentar»,
 * «Volver a abrir para corregir» and a confirmed takeover do.
 */
export function useClaimGate({ teamId, matchId, store, online, transport, now = Date.now, timers = windowTimers, claimTimeoutMs = CLAIM_TIMEOUT_MS, onChanged }: Options): ClaimGate {
  const [state, setStateValue] = useState<ClaimGateState>({ kind: "opening" });
  const [notice, setNotice] = useState<string | null>(null);
  const [takeover, setTakeoverValue] = useState<TakeoverView | null>(null);
  const stateRef = useRef(state);
  const takeoverRef = useRef(takeover);
  const attempt = useRef(0);
  const latest = useRef({ store, online, transport, now, timers, onChanged, teamId, claimTimeoutMs });
  useEffect(() => {
    latest.current = { store, online, transport, now, timers, onChanged, teamId, claimTimeoutMs };
  });

  const setState = useCallback((next: ClaimGateState) => {
    stateRef.current = next;
    setStateValue(next);
  }, []);
  const setTakeover = useCallback((next: TakeoverView | null) => {
    takeoverRef.current = next;
    setTakeoverValue(next);
  }, []);
  const wire = useCallback((): ClaimTransport => latest.current.transport ?? createClaimTransport(latest.current.teamId), []);

  /** Applies a claim answer to the device's own claim and to the gate. Returns false when a newer attempt superseded it. */
  const apply = useCallback(
    async (log: LocalEventLog, deviceId: string, answer: ClaimTransportResult & { readonly ok: true }, id: number): Promise<boolean> => {
      const before = await log.getClaim(matchId);
      const outcome = await applyClaimResponse(log, matchId, deviceId, answer.response, latest.current.now());
      if (attempt.current !== id) return false;
      if (outcome.kind === "held") {
        setState(HELD);
        setTakeover(null);
        if (!(before?.status === "held" && before.epoch === outcome.claim.epoch)) latest.current.onChanged?.("claimed");
      } else {
        setState({ kind: "held-by-other", holder: { epoch: outcome.epoch, claimedAt: outcome.claimedAt, syncedAt: outcome.syncedAt } });
        if (outcome.orphaned) latest.current.onChanged?.("lost");
      }
      return true;
    },
    [matchId, setState, setTakeover],
  );

  /**
   * Runs the claim. With a `fallback` it shows `claiming` and, if the answer fails or takes too long, ends in the
   * fallback's state; without one it is a background check that never changes the console on failure.
   */
  const claimNow = useCallback(
    async (fallback: Fallback | null): Promise<void> => {
      const { store: log, timers: clock } = latest.current;
      if (log === null) return;
      const id = ++attempt.current;
      setNotice(null);
      let timer: unknown = null;
      if (fallback !== null) {
        setState({ kind: "claiming" });
        timer = clock.set(() => {
          if (attempt.current === id && stateRef.current.kind === "claiming") setState(fallback({ reason: "timeout", message: "" }));
        }, latest.current.claimTimeoutMs);
      }
      let deviceId = "";
      let answer: ClaimTransportResult;
      try {
        deviceId = await log.getOrCreateDeviceId();
        answer = await wire().claim(matchId, deviceId);
      } catch {
        answer = unavailable();
      }
      if (timer !== null) clock.clear(timer);
      if (attempt.current !== id) return;
      if (answer.ok) {
        await apply(log, deviceId, answer, id);
        return;
      }
      if (fallback !== null) setState(fallback(answer));
    },
    [matchId, apply, setState, wire],
  );

  // The device's own claim decides what the console shows first; the network only confirms it (S39).
  useEffect(() => {
    if (store === null) return;
    let cancelled = false;
    void (async () => {
      const local = await store.getClaim(matchId);
      if (cancelled) return;
      const isOnline = latest.current.online;
      if (local?.status === "held") {
        setState(HELD);
        if (isOnline) void claimNow(null);
      } else if (local?.status === "lost") {
        setState({ kind: "held-by-other", holder: null });
        if (isOnline) void claimNow(null);
      } else if (isOnline) {
        void claimNow(readOnly);
      } else {
        setState({ kind: "read-only", cause: "offline", message: null });
      }
    })();
    return () => {
      cancelled = true;
      attempt.current += 1;
    };
  }, [store, matchId, claimNow, setState]);

  // The connection returned: a read-only console claims by itself (S38.2); a lost claim learns who holds the match.
  useEffect(() => {
    if (!online) return;
    const current = stateRef.current;
    if (current.kind === "read-only") void claimNow(readOnly);
    else if (current.kind === "held-by-other" && current.holder === null) void claimNow(null);
  }, [online, claimNow]);

  const retry = useCallback(() => {
    if (!latest.current.online) {
      setNotice(OFFLINE_RETRY);
      return;
    }
    void claimNow(readOnly);
  }, [claimNow]);

  const reopen = useCallback(() => {
    if (!latest.current.online) {
      setNotice(OFFLINE_REOPEN);
      return;
    }
    void claimNow(backToReleased);
  }, [claimNow]);

  const resync = useCallback(async () => {
    const log = latest.current.store;
    if (log === null || stateRef.current.kind !== "held") return;
    const local = await log.getClaim(matchId);
    if (stateRef.current.kind !== "held") return;
    if (local?.status === "released") {
      setState({ kind: "released" });
    } else if (local?.status === "lost") {
      setState({ kind: "held-by-other", holder: null });
      if (latest.current.online) void claimNow(null);
    }
  }, [matchId, claimNow, setState]);

  // Another tab of this device may have released the claim while this one was in the background (PD-8): coming back
  // re-reads the device's own claim, so the console shows «Volver a abrir para corregir» before the next tap. The read
  // is local only; it never waits for the network (D-12).
  useEffect(() => {
    const onFocus = (): void => void resync();
    const onVisible = (): void => {
      if (document.visibilityState === "visible") void resync();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [resync]);

  const recheck = useCallback(() => {
    if (latest.current.online && stateRef.current.kind === "held") void claimNow(null);
  }, [claimNow]);

  const openTakeover = useCallback(() => {
    if (!latest.current.online) {
      setNotice(OFFLINE_TAKEOVER);
      return;
    }
    const current = stateRef.current;
    if (current.kind !== "held-by-other" || current.holder === null) return;
    setNotice(null);
    setTakeover({ holder: current.holder, busy: false, refreshed: false, error: null });
  }, [setTakeover]);

  const cancelTakeover = useCallback(() => setTakeover(null), [setTakeover]);

  const confirmTakeover = useCallback(async () => {
    const view = takeoverRef.current;
    const log = latest.current.store;
    if (view === null || view.busy || log === null) return;
    setTakeover({ ...view, busy: true, error: null });
    const failed = (message: string | null): void => setTakeover({ ...view, busy: false, error: message === null || message === "" ? TAKEOVER_FAILED : message });

    let deviceId: string;
    let answer: TakeOverTransportResult;
    try {
      deviceId = await log.getOrCreateDeviceId();
      answer = await wire().takeOver(matchId, deviceId, view.holder.epoch);
    } catch {
      failed(null);
      return;
    }

    if (answer.ok) {
      attempt.current += 1;
      await log.setClaim({ matchId, deviceId, epoch: answer.epoch, status: "held", claimedAt: latest.current.now() });
      setState(HELD);
      setTakeover(null);
      latest.current.onChanged?.("claimed");
      return;
    }
    if (answer.reason !== "epoch-moved") {
      failed(answer.reason === "unavailable" ? null : answer.message);
      return;
    }

    // The epoch moved while the dialog was open: nothing was taken over. Read the claim again and ask once more (S43.2).
    const id = ++attempt.current;
    let fresh: ClaimTransportResult;
    try {
      fresh = await wire().claim(matchId, deviceId);
    } catch {
      failed(null);
      return;
    }
    if (!fresh.ok) {
      failed(null);
      return;
    }
    const applied = await apply(log, deviceId, fresh, id);
    if (!applied) return;
    if (fresh.response.status === "held-by-other") {
      setTakeover({
        holder: { epoch: fresh.response.epoch, claimedAt: fresh.response.claimedAt, syncedAt: fresh.response.syncedAt },
        busy: false,
        refreshed: true,
        error: null,
      });
    }
  }, [matchId, apply, setState, setTakeover, wire]);

  return { state, canRecord: state.kind === "held", notice, takeover, retry, reopen, openTakeover, confirmTakeover, cancelTakeover, resync, recheck };
}
