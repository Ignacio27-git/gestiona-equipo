"use client";

import { useCallback, useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** A magnet on the pitch or the bench: the only kind the 1.8 console knows. */
export interface PitchBenchPick {
  readonly place: "pitch" | "bench";
  readonly playerId: string;
}

/** A magnet as the source of a drag. «out» (the lineup editor's «No viene» list) is never a target. */
export interface MagnetPick {
  readonly place: "pitch" | "bench" | "out";
  readonly playerId: string;
}

/** An empty slot of the pitch (`data-free-slot`). */
export interface FreeSlotTarget {
  readonly place: "slot";
  readonly slotId: string;
}

/** A whole list of the lineup editor (`data-drop-zone`). */
export interface ZoneTarget {
  readonly place: "zone";
  readonly zone: "bench" | "out";
}

export type DropTarget = MagnetPick | FreeSlotTarget | ZoneTarget;

interface Options<From extends MagnetPick = PitchBenchPick, Onto extends DropTarget = PitchBenchPick> {
  /**
   * Called once when a magnet is released over a target the rule accepts. It only selects the pair (D-10 flow
   * follows). By default the target is a pitch/bench magnet; a caller that widens `accepts` names the wider types.
   */
  readonly onDrop: (from: From, onto: Onto) => void;
  /**
   * Opt-in rule for a valid target. Defaults to a magnet of the other side (pitch to bench or back), so a free slot,
   * a zone and an «out» magnet are refused and the 1.8 console is unchanged. A magnet is never a target for itself.
   */
  readonly accepts?: (from: From, onto: Onto) => boolean;
  /** The element under a point; injectable for tests (jsdom has no layout). */
  readonly elementAt?: (x: number, y: number) => Element | null;
}

/** Pointer travel (px) before a press becomes a drag; smaller moves are taps. */
export const DRAG_THRESHOLD_PX = 8;

const isPitchOrBench = (place: string): place is "pitch" | "bench" => place === "pitch" || place === "bench";

const acceptsOtherSide = (from: MagnetPick, onto: DropTarget): boolean =>
  isPitchOrBench(from.place) && isPitchOrBench(onto.place) && from.place !== onto.place;

const pickOf = (element: Element | null): MagnetPick | null => {
  const magnet = element?.closest<HTMLElement>("[data-player-id]");
  const playerId = magnet?.dataset.playerId;
  const place = magnet?.dataset.place;
  return playerId && (place === "pitch" || place === "bench" || place === "out") ? { place, playerId } : null;
};

/**
 * What is under the pointer, in this order: a pitch/bench magnet, a free slot, the closest zone. An «out» magnet is
 * never a target: it resolves to the zone it sits in.
 */
const targetOf = (element: Element | null): DropTarget | null => {
  const magnet = pickOf(element);
  if (magnet && magnet.place !== "out") return magnet;
  const slotId = element?.closest<HTMLElement>("[data-free-slot]")?.dataset.freeSlot;
  if (slotId) return { place: "slot", slotId };
  const zone = element?.closest<HTMLElement>("[data-drop-zone]")?.dataset.dropZone;
  return zone === "bench" || zone === "out" ? { place: "zone", zone } : null;
};

/**
 * Pointer drag of the magnets, by event delegation on one container that holds them (no library). The drag only
 * proposes a pair: the confirm step is the same as for two taps. A press that does not travel stays a tap, and the
 * click that follows a real drag is swallowed so it cannot also select the magnet.
 */
export function useMagnetDrag<From extends MagnetPick = PitchBenchPick, Onto extends DropTarget = PitchBenchPick>({
  onDrop,
  accepts = acceptsOtherSide,
  elementAt = (x, y) => document.elementFromPoint(x, y),
}: Options<From, Onto>) {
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
        const onto = targetOf(elementAt(event.clientX, event.clientY));
        const itself = onto !== null && "playerId" in onto && onto.playerId === origin.pick.playerId;
        // The rule decides which sources and targets are valid; the generics only name what a caller's rule lets through.
        if (onto && !itself && accepts(origin.pick as From, onto as Onto)) onDrop(origin.pick as From, onto as Onto);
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
