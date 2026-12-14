import { POSITIONS, type Position } from "@/application/team/presentation";

/** Short label in the squad row (PT matches the magnet's goalkeeper tag) and the full word for forms and screen readers. */
export const POSITION_LABELS: Record<Position, { short: string; long: string }> = {
  GK: { short: "PT", long: "Portero" },
  DEF: { short: "DEF", long: "Defensa" },
  MID: { short: "MED", long: "Medio" },
  FWD: { short: "DEL", long: "Delantero" },
};

/** Radios of the position field: "no position" first, so it is the default (position is optional). */
export const POSITION_OPTIONS: readonly { id: string; label: string }[] = [
  { id: "", label: "Sin posición" },
  ...POSITIONS.map((position) => ({ id: position, label: POSITION_LABELS[position].long })),
];
