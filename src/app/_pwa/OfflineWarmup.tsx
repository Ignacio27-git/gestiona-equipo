"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { requestWarmup } from "@/app/_pwa/sw-client";
import { warmupUrls } from "@/application/pwa/warmup-urls";
import { preloadPdfLibrary } from "@/infrastructure/pdf";

/** Quiet period before asking for a warm-up: a burst of events costs one request. */
export const OFFLINE_WARMUP_DELAY_MS = 1500;

type OfflineWarmupProps = {
  /** Changes whenever the page's content does (the live console passes its event-log length) so the snapshot is renewed. */
  revision?: number;
};

/**
 * Keeps the live console and the lineup of the match being viewed ready offline. It only asks while online and after a
 * quiet period; the worker does the fetching and storing. It also preloads the PDF library so its chunks are cached.
 */
export function OfflineWarmup({ revision = 0 }: OfflineWarmupProps) {
  const pathname = usePathname() ?? "";

  useEffect(() => {
    const urls = warmupUrls(pathname);
    if (urls.length === 0) return;
    const timer = setTimeout(() => {
      if (!navigator.onLine) return;
      requestWarmup(urls).catch(() => undefined);
      preloadPdfLibrary();
    }, OFFLINE_WARMUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pathname, revision]);

  return null;
}
