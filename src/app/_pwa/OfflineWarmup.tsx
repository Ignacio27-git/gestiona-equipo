"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { preloadLocalStore } from "@/app/_local-store/local-event-log";
import { requestWarmup } from "@/app/_pwa/sw-client";
import { warmupUrls } from "@/application/pwa/warmup-urls";
import { preloadPdfLibrary } from "@/infrastructure/pdf";

/** Quiet period before asking for a warm-up: a burst of events costs one request. */
export const OFFLINE_WARMUP_DELAY_MS = 1500;

/**
 * Keeps the live console and the lineup of the match being viewed ready offline. It only asks while online and after a
 * quiet period; the worker does the fetching and storing. It asks once per mount and page: the console keeps its events
 * on the device, so its server snapshot no longer changes as the match goes on (D-49). It also preloads the PDF library
 * and the local store so their chunks are cached.
 */
export function OfflineWarmup() {
  const pathname = usePathname() ?? "";

  useEffect(() => {
    const urls = warmupUrls(pathname);
    if (urls.length === 0) return;
    const timer = setTimeout(() => {
      if (!navigator.onLine) return;
      requestWarmup(urls).catch(() => undefined);
      preloadPdfLibrary();
      preloadLocalStore();
    }, OFFLINE_WARMUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pathname]);

  return null;
}
