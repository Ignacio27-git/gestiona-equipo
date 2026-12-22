"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The horizontal scroll region of the season table. A sort tap reloads the page and the browser starts the region at
 * the left again, which can leave the sorted column off screen: once the page is shown, the sorted header is brought
 * into view next to the sticky name column. The jump is instant (nothing animates, so `prefers-reduced-motion` is
 * respected) and happens before the user can act on the table. `sortKey` changes with every order.
 */
export function ScrollRegion({ label, sortKey, children }: { label: string; sortKey: string; children: ReactNode }) {
  const region = useRef<HTMLDivElement>(null);
  const fade = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = region.current;
    const sorted = element?.querySelector<HTMLElement>('th[aria-sort="ascending"], th[aria-sort="descending"]');
    if (element === null || element === undefined || sorted === null || sorted === undefined) return;
    // The sticky name column covers the left edge of the visible area.
    const covered = element.querySelector<HTMLElement>("th[data-sticky]")?.offsetWidth ?? 0;
    const left = sorted.offsetLeft;
    const right = left + sorted.offsetWidth;
    // While columns follow the sorted one, the fade covers the right edge: keep the sorted header clear of it.
    const reserved = right < element.scrollWidth - 1 ? (fade.current?.offsetWidth ?? 0) : 0;
    if (left < element.scrollLeft + covered) element.scrollLeft = Math.max(0, left - covered);
    else if (right + reserved > element.scrollLeft + element.clientWidth) element.scrollLeft = right + reserved - element.clientWidth;
  }, [sortKey]);

  // Phones use overlay scrollbars, so a soft fade on the right edge hints that more columns are off screen.
  const [moreToRight, setMoreToRight] = useState(false);
  useEffect(() => {
    const element = region.current;
    if (element === null) return;
    const update = () => setMoreToRight(element.scrollWidth - element.clientWidth - element.scrollLeft > 1);
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    if (element.firstElementChild !== null) observer?.observe(element.firstElementChild);
    return () => {
      element.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, []);

  return (
    <div className="relative">
      <div ref={region} role="region" aria-label={label} tabIndex={0} className="overflow-x-auto">
        {children}
      </div>
      <div
        ref={fade}
        aria-hidden="true"
        data-scroll-fade=""
        data-visible={moreToRight}
        className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-r from-transparent to-board opacity-0 transition-opacity data-[visible=true]:opacity-100 motion-reduce:transition-none"
      />
    </div>
  );
}
