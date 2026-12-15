"use client";

import { useCallback, useRef, useState, type MouseEvent, type PointerEvent } from "react";

export interface MagnetPick {
  readonly place: "pitch" | "bench";
  readonly playerId: string;
}

interface Options {
  /** Called once when a magnet is released over a magnet the rule accepts. It only selects the pair (D-10 flow follows). */
  readonly onDrop: (from: MagnetPick, onto: MagnetPick) => void;
  /**
   * Opt-in rule for a valid target. Defaults to a magnet of the other side (pitch to bench or back); a pitch that
   * swaps its own players passes a wider rule. A magnet is never a target for itself.
   */
  readonly accepts?: (from: MagnetPick, onto: MagnetPick) => boolean;
  /** The element under a point; injectable for tests (jsdom has no layout). */
  readonly elementAt?: (x: number, y: number) => Element | null;
}

/** Pointer travel (px) before a press becomes a drag; smaller moves are taps. */
export const DRAG_THRESHOLD_PX = 8;

const acceptsOtherSide = (from: MagnetPick, onto: MagnetPick): boolean => from.place !== onto.place;

const pickOf = (element: Element | null): MagnetPick | null => {
  const magnet = element?.closest<HTMLElement>("[data-player-id]");
  const playerId = magnet?.dataset.playerId;
  const place = magnet?.dataset.place;
  return playerId && (place === "pitch" || place === "bench") ? { place, playerId } : null;
};

/**
 * Pointer drag of the magnets, by event delegation on one container that holds them (no library). The drag only
 * proposes a pair: the confirm step is the same as for two taps. A press that does not travel stays a tap, and the
 * click that follows a real drag is swallowed so it cannot also select the magnet.
 */
export function useMagnetDrag({
  onDrop,
  accepts = acceptsOtherSide,
  elementAt = (x, y) => document.elementFromPoint(x, y),
}: Options) {
  const start = useRef<{ pick: MagnetPick; x: number; y: number; pointerId: number } | null>(null);
  const dragged = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const reset = useCallback(() => {
    start.current = null;
    setDraggingId(null);
  }, []);

  const onPointerDown = useCallback((event: PointerEvent) => {
    dragged.current = false;
    const pick = pickOf(event.target as Element);
    start.current = pick ? { pick, x: event.clientX, y: event.clientY, pointerId: event.pointerId } : null;
  }, []);

  const onPointerMove = useCallback((event: PointerEvent) => {
    const origin = start.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) >= DRAG_THRESHOLD_PX) {
      dragged.current = true;
      setDraggingId(origin.pick.playerId);
    }
  }, []);

  const onPointerUp = useCallback(
    (event: PointerEvent) => {
      const origin = start.current;
      if (origin && dragged.current) {
        const onto = pickOf(elementAt(event.clientX, event.clientY));
        if (onto && onto.playerId !== origin.pick.playerId && accepts(origin.pick, onto)) onDrop(origin.pick, onto);
      }
      reset();
    },
    [accepts, elementAt, onDrop, reset],
  );

  const onPointerCancel = useCallback(() => {
    dragged.current = false;
    reset();
  }, [reset]);

  const onClickCapture = useCallback((event: MouseEvent) => {
    if (!dragged.current) return;
    dragged.current = false;
    event.stopPropagation();
    event.preventDefault();
  }, []);

  return { containerProps: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClickCapture }, draggingId };
}
