"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

const DISMISSED_KEY = "ge:update-hint-dismissed";

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Tells the coach a newer version is waiting. Informative only: the update applies the next time the app is opened, so
 * there is no reload action, and it never shows on the live console where nothing may interrupt a running match (D-48).
 */
export function UpdateHint() {
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(wasDismissed);

  const onLiveConsole = pathname.replace(/\/+$/, "").endsWith("/directo");
  if (dismissed || onLiveConsole) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Private mode: the hint is simply hidden until the next page load.
    }
    setDismissed(true);
  };

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-line-strong bg-board-2 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] pl-[calc(16px+env(safe-area-inset-left))] pr-[calc(16px+env(safe-area-inset-right))]"
    >
      <p className="type-body flex-1">Nueva versión lista: se aplicará la próxima vez que abras la app.</p>
      <button type="button" className="type-label min-h-11 shrink-0 px-3 underline" onClick={dismiss}>
        Entendido
      </button>
    </div>
  );
}
