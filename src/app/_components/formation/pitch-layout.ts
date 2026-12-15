import type { CSSProperties } from "react";

import type { Formation, FormationSlot } from "@/domain/formation";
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
