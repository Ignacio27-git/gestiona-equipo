"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The horizontal scroll region of the season table. A sort tap reloads the page and the browser starts the region at
 * the left again, which can leave the sorted column off screen: once the page is shown, the sorted header is brought
 * into view next to the sticky name column. The jump is instant (nothing animates, so `prefers-reduced-motion` is
 * respected) and happens before the user can act on the table. `sortKey` changes with every order.
 */
export function ScrollRegion({ label, sortKey, children }: { label: string; sortKey: string; children: ReactNode }) {
  const region = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = region.current;
    const sorted = element?.querySelector<HTMLElement>('th[aria-sort="ascending"], th[aria-sort="descending"]');
    if (element === null || element === undefined || sorted === null || sorted === undefined) return;
    // The sticky name column covers the left edge of the visible area.
    const covered = element.querySelector<HTMLElement>("th[data-sticky]")?.offsetWidth ?? 0;
    const left = sorted.offsetLeft;
    const right = left + sorted.offsetWidth;
    if (left < element.scrollLeft + covered) element.scrollLeft = Math.max(0, left - covered);
    else if (right > element.scrollLeft + element.clientWidth) element.scrollLeft = right - element.clientWidth;
  }, [sortKey]);

  return (
    <div ref={region} role="region" aria-label={label} tabIndex={0} className="overflow-x-auto">
      {children}
    </div>
  );
}
