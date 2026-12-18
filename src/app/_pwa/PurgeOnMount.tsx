"use client";

import { useEffect } from "react";

import { purgePrivateCaches } from "@/app/_pwa/sw-client";

/** Mounted on /entrar, where logging out and an expired session both land: nothing personal may stay on the device. */
export function PurgeOnMount() {
  useEffect(() => {
    purgePrivateCaches().catch(() => undefined);
  }, []);

  return null;
}
