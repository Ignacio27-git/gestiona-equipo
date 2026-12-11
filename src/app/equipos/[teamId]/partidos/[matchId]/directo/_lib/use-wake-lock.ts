"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** `unsupported`: no Wake Lock API. `active`: the screen is being kept on. `released`: not held (not wanted, lost or refused). */
export type WakeLockStatus = "unsupported" | "active" | "released";

const supported = (): boolean => typeof navigator !== "undefined" && "wakeLock" in navigator;
const noSubscription = () => () => undefined;
// The server cannot know what the browser supports: it renders as if supported, so the first client render (which
// reuses this snapshot while hydrating) matches it; the real support is read right after.
const serverSupport = () => true;

/**
 * Best-effort screen wake lock while the live console is in use. The browser drops the lock whenever the page is
 * hidden, so the hook follows the sentinel's `release` event and asks again when the page is visible. A refusal
 * (permissions policy, low battery, hidden page) is never an error for the coach: it only shows as `released`.
 * Nothing in the console depends on this lock: the clock is derived from stored instants (R4.15).
 */
export function useWakeLock(wanted: boolean): WakeLockStatus {
  const [status, setStatus] = useState<WakeLockStatus>("released");
  const isSupported = useSyncExternalStore(noSubscription, supported, serverSupport);

  useEffect(() => {
    if (!isSupported || !wanted) return;
    let alive = true;
    let sentinel: WakeLockSentinel | null = null;

    const acquire = async () => {
      if (sentinel !== null && !sentinel.released) return;
      try {
        const granted = await navigator.wakeLock.request("screen");
        if (!alive) {
          void granted.release();
          return;
        }
        sentinel = granted;
        granted.addEventListener("release", () => {
          if (sentinel === granted) setStatus("released");
        });
        setStatus("active");
      } catch {
        if (alive) setStatus("released");
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };

    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
      const held = sentinel;
      sentinel = null;
      if (held !== null) void held.release().catch(() => undefined);
      setStatus("released");
    };
  }, [isSupported, wanted]);

  return isSupported ? status : "unsupported";
}
