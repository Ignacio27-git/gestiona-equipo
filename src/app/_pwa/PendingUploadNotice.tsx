"use client";

import { useEffect, useState } from "react";

import { readMatchPending } from "@/app/_local-store/pending-events";

/**
 * Shown on the server pages of a match (lineup and report) when this device still holds events of it that did not reach
 * the server (ES-12): what these pages show is the server's state, so the coach must know it is behind. Orphans never
 * show it (they will never upload), and another match's rows do not either. Read in the browser only, after mounting.
 */
export function PendingUploadNotice({ matchId }: { matchId: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let active = true;
    const read = (): void => {
      void readMatchPending(matchId).then((value) => {
        if (active) setCount(value);
      });
    };
    const onVisible = (): void => {
      if (document.visibilityState === "visible") read();
    };
    read();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [matchId]);

  if (count === 0) return null;
  return (
    <p role="status" className="type-body border-l-4 border-magnet bg-board-2 px-3 py-2">
      {`Este dispositivo guarda ${count === 1 ? "1 evento" : `${count} eventos`} de este partido sin subir: lo que ves aquí es lo que ya está en el servidor. ${count === 1 ? "Se subirá" : "Se subirán"} al abrir el partido en directo con conexión.`}
    </p>
  );
}
