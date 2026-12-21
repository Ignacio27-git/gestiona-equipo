"use client";

import { useEffect } from "react";

import { purgeSettled } from "@/app/_local-store/pending-events";

/**
 * Mounted on the live console (ES-10): matches other than this one that ended, were released and have nothing pending
 * are cleared from the device. Never the mounted match, never a pending row, never an orphan. Housekeeping only: it
 * runs after mounting and a failure is ignored.
 */
export function SettledMatchesPurge({ matchId }: { matchId: string }) {
  useEffect(() => {
    purgeSettled(matchId).catch(() => undefined);
  }, [matchId]);

  return null;
}
