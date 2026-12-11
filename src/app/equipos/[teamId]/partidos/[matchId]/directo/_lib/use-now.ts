"use client";

import { useEffect, useState } from "react";

/** How often the running clock redraws: twice a second keeps the seconds from skipping. */
export const TICK_MS = 500;

/**
 * The current instant for the console. The first render uses the server's `initial` instant so the markup matches
 * the one rendered on the server (no hydration mismatch); right after mounting it switches to the browser clock.
 * While `active` it ticks, and whenever the page becomes visible again it refreshes at once, because timers are
 * throttled or paused while the screen is locked. The clock is always derived from the stored instants, never from
 * this counter (D-11).
 */
export function useNow(initial: number, active: boolean, intervalMs: number = TICK_MS): number {
  const [now, setNow] = useState(initial);

  useEffect(() => {
    // Next macrotask, not inside the effect body: hydration finishes with the server's instant first.
    const timer = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [active, intervalMs]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  return now;
}
