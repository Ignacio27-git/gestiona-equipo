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

/** Where a slot is drawn on a narrow pitch; `split` marks players of a row drawn as two aligned sub-rows. */
export type NarrowPlace = { x: number; y: number; split: boolean };

/** A row this long is drawn as two sub-rows on a narrow pitch (a phone fits at most four across). */
const SPLIT_ROW_FROM = 5;
/** The three shared columns of a sub-row (the same safe margin as three across, so regular magnets stay inside). */
const SUB_ROW_COLUMNS = [0.17, 0.5, 0.83] as const;
/** The two columns of a sub-row of two: centred between the three columns. */
const SUB_ROW_PAIR = [0.33, 0.67] as const;
/** Centre of the top band: the smallest y that keeps the magnet, its delta badge and its name inside the pitch. */
const NARROW_TOP = 0.08;
/** Centre of the goalkeeper band, as in the catalog. */
const NARROW_GK = 0.94;

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Display places for a narrow pitch (layout only; the catalog coordinates stay the wide layout).
 * - A row of six becomes two rows of three on the same columns: players come in left-to-right pairs, each pair
 *   stacked in one column (the left player of the pair in the FRONT sub-row, the right one in the BACK sub-row).
 * - A row of five becomes a row of three (players 1, 3, 5, FRONT) plus a row of two centred between the columns
 *   (players 2, 4, BACK). Left-to-right order holds inside each sub-row.
 * - Other rows keep their catalog x. Every band, split or not, is spread evenly from NARROW_TOP (the front band)
 *   to the goalkeeper band, so the whole pitch height is used whatever the formation.
 */
export function narrowLayout(formation: Formation): ReadonlyMap<SlotId, NarrowPlace> {
  const places = new Map<SlotId, NarrowPlace>(formation.slots.map((slot) => [slot.id, { x: slot.x, y: slot.y, split: false }]));
  const rows = new Map<number, FormationSlot[]>();
  for (const slot of formation.slots) {
    if (slot.role !== "GK") rows.set(slot.y, [...(rows.get(slot.y) ?? []), slot]);
  }
  const ordered = [...rows.entries()].sort(([a], [b]) => b - a).map(([, slots]) => [...slots].sort((a, b) => a.x - b.x));
  const bandCount = ordered.reduce((sum, slots) => sum + (slots.length >= SPLIT_ROW_FROM ? 2 : 1), 0);
  const step = (NARROW_GK - NARROW_TOP) / bandCount;
  /** y of the `index`-th band counted from the back (just in front of the goalkeeper). */
  const bandY = (index: number): number => round3(NARROW_GK - (index + 1) * step);

  let band = 0;
  for (const slots of ordered) {
    if (slots.length < SPLIT_ROW_FROM) {
      for (const slot of slots) places.set(slot.id, { x: slot.x, y: bandY(band), split: false });
      band += 1;
      continue;
    }
    const [back, front] = [bandY(band), bandY(band + 1)];
    slots.forEach((slot, index) => {
      if (slots.length % 2 === 0) {
        // Even row: left-to-right pairs share a column; the left one of the pair is in front.
        places.set(slot.id, { x: SUB_ROW_COLUMNS[Math.floor(index / 2)] as number, y: index % 2 === 0 ? front : back, split: true });
      } else {
        // Odd row (five): the three on the columns in front, the two between them behind.
        const wide = index % 2 === 0;
        const x = wide ? SUB_ROW_COLUMNS[index / 2] : SUB_ROW_PAIR[(index - 1) / 2];
        places.set(slot.id, { x: x as number, y: wide ? front : back, split: true });
      }
    });
    band += 2;
  }
  return places;
}

/** The narrow place as custom properties; the stylesheet swaps them in inside the narrow container query. */
export function narrowStyle(place: NarrowPlace): { "--slot-xn": number; "--slot-yn": number } {
  return { "--slot-xn": place.x, "--slot-yn": place.y };
}
