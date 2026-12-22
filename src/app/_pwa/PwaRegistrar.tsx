"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { isUnder } from "@/application/pwa/paths";
import { UpdateHint } from "@/app/_pwa/UpdateHint";
import { registerServiceWorker } from "@/app/_pwa/sw-client";

/**
 * Registers the service worker in production only (development and tests never run one) and shows the update hint when
 * a newer worker is waiting. It skips the public family pages (`/familias`), which are network-only and have no app
 * scope to install. It renders nothing else: no install button or banner (D-48).
 */
export function PwaRegistrar() {
  const [updateReady, setUpdateReady] = useState(false);
  const skip = isUnder(usePathname() ?? "", "/familias");

  useEffect(() => {
    if (skip || process.env.NODE_ENV !== "production") return;
    registerServiceWorker(() => setUpdateReady(true)).catch(() => undefined);
  }, [skip]);

  return updateReady ? <UpdateHint /> : null;
}
