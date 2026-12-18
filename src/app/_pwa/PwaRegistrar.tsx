"use client";

import { useEffect, useState } from "react";

import { UpdateHint } from "@/app/_pwa/UpdateHint";
import { registerServiceWorker } from "@/app/_pwa/sw-client";

/**
 * Registers the service worker in production only (development and tests never run one) and shows the update hint when
 * a newer worker is waiting. It renders nothing else: no install button or banner (D-48).
 */
export function PwaRegistrar() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    registerServiceWorker(() => setUpdateReady(true)).catch(() => undefined);
  }, []);

  return updateReady ? <UpdateHint /> : null;
}
