import type { CSSProperties } from "react";

import type { Formation, FormationSlot, SlotId } from "@/domain/formation";
import type { Position } from "@/domain/player";

/** «dense» pitches get compact magnets only while the pitch is narrow (CSS container query, not decided here). */
export type PitchDensity = "regular" | "dense";

/** A row this long, or this many rows, no longer fits regular magnets on a phone-wide pitch. */
const COMPACT_ROW_LENGTH = 4;
const COMPACT_ROW_COUNT = 4;

/** Whole-pitch density: dense when any outfield row holds four or more players or there are four outfield rows. */
export function pitchDensity(formation: Formation): PitchDensity {
  const rows = new Map<number, number>();
  for (const slot of formation.slots) {
    if (slot.role !== "GK") rows.set(slot.y, (rows.get(slot.y) ?? 0) + 1);
  }
  const longest = Math.max(0, ...rows.values());
  return longest >= COMPACT_ROW_LENGTH || rows.size >= COMPACT_ROW_COUNT ? "dense" : "regular";
}

const ROLE_LABELS: Readonly<Record<Position, { short: string; name: string }>> = {
  GK: { short: "POR", name: "portero" },
  DEF: { short: "DEF", name: "defensa" },
  MID: { short: "MED", name: "medio" },
  FWD: { short: "DEL", name: "delantero" },
};

/** Short role shown inside an empty slot. */
export const roleLabel = (role: Position): string => ROLE_LABELS[role].short;

/** Lower-case role word for screen readers («Puesto libre: defensa»). */
export const roleName = (role: Position): string => ROLE_LABELS[role].name;

/** Slot position as unitless custom properties; the stylesheet turns them into container-relative offsets. */
export function slotStyle(slot: FormationSlot): CSSProperties & { "--slot-x": number; "--slot-y": number } {
  return { "--slot-x": slot.x, "--slot-y": slot.y };
}

/** Where a slot is drawn on a narrow pitch; `split` marks players of a row drawn as two staggered sub-rows. */
export type NarrowPlace = { x: number; y: number; split: boolean };

/** A row this long is drawn as two staggered sub-rows on a narrow pitch (a phone fits at most four across). */
const SPLIT_ROW_FROM = 5;
/** Horizontal margin of a split row: the same safe margin as three across, so regular magnets stay inside the pitch. */
const SPLIT_MARGIN = 0.17;
/** Row bands (back to front) of a narrow pitch by number of outfield bands; the same bands as a four-row catalog formation. */
const NARROW_BANDS: Readonly<Record<number, readonly number[]>> = { 4: [0.76, 0.58, 0.4, 0.22] };

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Display places for a narrow pitch (layout only; the catalog coordinates stay the wide layout).
 * A row of five or six is drawn as two sub-rows, zigzag from left to right: players 1, 3, 5 (the outer pair and
 * the centre of a five, the left-outer of a six) stand in the FRONT sub-row, players 2, 4 (, 6) in the BACK one.
 * Players keep their left-to-right order and spread over the same margins as three across. Other rows keep their
 * x and take their own band, so a formation with one split row has four bands. A pitch without such a row, or a
 * band count with no table, keeps the catalog places.
 */
export function narrowLayout(formation: Formation): ReadonlyMap<SlotId, NarrowPlace> {
  const places = new Map<SlotId, NarrowPlace>(formation.slots.map((slot) => [slot.id, { x: slot.x, y: slot.y, split: false }]));
  const rows = new Map<number, FormationSlot[]>();
  for (const slot of formation.slots) {
    if (slot.role !== "GK") rows.set(slot.y, [...(rows.get(slot.y) ?? []), slot]);
  }
  const ordered = [...rows.entries()].sort(([a], [b]) => b - a).map(([, slots]) => [...slots].sort((a, b) => a.x - b.x));
  const bandCount = ordered.reduce((sum, slots) => sum + (slots.length >= SPLIT_ROW_FROM ? 2 : 1), 0);
  const bands = NARROW_BANDS[bandCount];
  if (!bands || bandCount === ordered.length) return places;

  let band = 0;
  for (const slots of ordered) {
    if (slots.length < SPLIT_ROW_FROM) {
      for (const slot of slots) places.set(slot.id, { x: slot.x, y: bands[band] as number, split: false });
      band += 1;
      continue;
    }
    const [back, front] = [bands[band] as number, bands[band + 1] as number];
    slots.forEach((slot, index) => {
      const x = round3(SPLIT_MARGIN + (index * (1 - 2 * SPLIT_MARGIN)) / (slots.length - 1));
      places.set(slot.id, { x, y: index % 2 === 0 ? front : back, split: true });
    });
    band += 2;
  }
  return places;
}

/** The narrow place as custom properties; the stylesheet swaps them in inside the narrow container query. */
export function narrowStyle(place: NarrowPlace): { "--slot-xn": number; "--slot-yn": number } {
  return { "--slot-xn": place.x, "--slot-yn": place.y };
}
