"use client";

import { useEffect, useState } from "react";

import { planSignInPurge, purgeMatchesWithoutPending, type SignInPurgePlan } from "@/app/_local-store/pending-events";
import { purgePrivateCaches } from "@/app/_pwa/sw-client";

const pendingNotice = (n: number): string =>
  n === 1 ? "Este dispositivo guarda 1 evento sin subir; se subirá al entrar y abrir el partido" : `Este dispositivo guarda ${n} eventos sin subir; se subirán al entrar y abrir el partido`;
const orphanNotice = (n: number): string =>
  n === 1
    ? "Se eliminan de este dispositivo 1 evento que no se subió porque otro dispositivo llevaba el partido"
    : `Se eliminan de este dispositivo ${n} eventos que no se subieron porque otro dispositivo llevaba el partido`;

/**
 * Mounted on /entrar, where logging out and an expired session both land: nothing personal may stay on the device.
 * Besides the personal caches, the matches this device holds with no pending row are removed together with their orphans
 * (ES-11.1, PD-6, PD-7); matches with pending rows are kept whole. The page says what it keeps and what it deletes
 * BEFORE it deletes: the plan is read and shown first, and the purge runs once that notice is on screen.
 */
export function PurgeOnMount() {
  const [plan, setPlan] = useState<SignInPurgePlan | null>(null);

  useEffect(() => {
    purgePrivateCaches().catch(() => undefined);
    let active = true;
    void planSignInPurge().then((found) => {
      if (active) setPlan(found);
    });
    return () => {
      active = false;
    };
  }, []);

  // The notice is committed before this effect runs, so the coach reads what is deleted while it is deleted.
  useEffect(() => {
    if (plan !== null) void purgeMatchesWithoutPending();
  }, [plan]);

  if (plan === null || (plan.pending === 0 && plan.orphansToDelete === 0)) return null;
  return (
    <>
      {plan.pending > 0 ? (
        <p role="status" className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
          {pendingNotice(plan.pending)}
        </p>
      ) : null}
      {plan.orphansToDelete > 0 ? (
        <p role="status" className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
          {orphanNotice(plan.orphansToDelete)}
        </p>
      ) : null}
    </>
  );
}
