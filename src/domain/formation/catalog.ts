import type { Position } from "@/domain/player";
import { deepFreeze } from "@/domain/shared/deep-freeze";
import type { Formation, FormationId, FormationSlot } from "./formation";

type Row = readonly [Exclude<Position, "GK">, number];

const GK_SLOT: FormationSlot = { id: "gk", role: "GK", x: 0.5, y: 0.94 };
const ROW_Y: Readonly<Record<number, readonly number[]>> = {
  3: [0.68, 0.44, 0.2],
  4: [0.76, 0.58, 0.4, 0.22],
};

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** Rows from this many players spread edge to edge so dense lines keep their magnets apart. */
const EDGE_SPREAD_FROM = 5;
const EDGE_MARGIN = 0.08;
/** Three across spread wider so regular (84px) magnets stay apart on a 360px phone. */
const THREE_ACROSS = 3;
const THREE_MARGIN = 0.17;

/** x for the `index`-th of `count` players in a line, left to right: even gaps, edge to edge for dense rows. */
const lineX = (index: number, count: number): number => {
  if (count >= EDGE_SPREAD_FROM) return round3(EDGE_MARGIN + (index * (1 - 2 * EDGE_MARGIN)) / (count - 1));
  if (count === THREE_ACROSS) return round3(THREE_MARGIN + (index * (1 - 2 * THREE_MARGIN)) / (count - 1));
  return round3((index + 1) / (count + 1));
};

/**
 * Builds a formation from its rows, back to front (a role may repeat to form two bands, e.g. 4-2-3-1 is
 * DEF 4, MID 2, MID 3, FWD 1). The name joins the row counts; slot ids number each role from 1, rows in order.
 * The coordinates are not part of the stable contract (D.4 revised the dense rows); the ids are.
 */
function fromRows(rows: readonly Row[]): Formation {
  const ys = ROW_Y[rows.length];
  if (!ys) throw new Error(`unsupported row count ${rows.length}`);
  const taken: Partial<Record<Position, number>> = {};
  const slots: FormationSlot[] = [GK_SLOT];
  rows.forEach(([role, count], rowIndex) => {
    for (let i = 0; i < count; i++) {
      const number = (taken[role] ?? 0) + 1;
      taken[role] = number;
      slots.push({ id: `${role.toLowerCase()}-${number}`, role, x: lineX(i, count), y: ys[rowIndex] as number });
    }
  });
  const counts = rows.map(([, count]) => count);
  const playersOnField = 1 + counts.reduce((sum, count) => sum + count, 0);
  const name = counts.join("-");
  return { id: `f${playersOnField}-${name}`, name, playersOnField, slots };
}

const d = (n: number): Row => ["DEF", n];
const m = (n: number): Row => ["MID", n];
const f = (n: number): Row => ["FWD", n];

/** Flat catalog in the confirmed order; the first entry of each player count is its default. Ids are append-only. */
export const FORMATIONS: readonly Formation[] = deepFreeze(
  [
    [d(3), m(2), f(1)],
    [d(2), m(3), f(1)],
    [d(3), m(1), f(2)],
    [d(2), m(2), f(2)],
    [d(3), m(3), f(1)],
    [d(3), m(2), f(2)],
    [d(2), m(3), f(2)],
    [d(3), m(1), f(3)],
    [d(4), m(4), f(2)],
    [d(4), m(3), f(3)],
    [d(4), m(2), m(3), f(1)],
    [d(3), m(5), f(2)],
    [d(3), m(6), f(1)],
    [d(3), m(4), f(3)],
    [d(5), m(3), f(2)],
    [d(5), m(4), f(1)],
    [d(5), m(2), f(3)],
  ].map(fromRows),
);

/** Formations for a number of players on the pitch, in catalog order; empty for an unsupported count. */
export function formationsFor(playersOnField: number): readonly Formation[] {
  return FORMATIONS.filter((formation) => formation.playersOnField === playersOnField);
}

/** The first formation of the count, or undefined when the count has none. */
export function defaultFormationFor(playersOnField: number): Formation | undefined {
  return formationsFor(playersOnField)[0];
}

/** The catalog entry with this id among the formations of the given player count, or undefined. */
export function findFormation(id: FormationId, playersOnField: number): Formation | undefined {
  return formationsFor(playersOnField).find((formation) => formation.id === id);
}
