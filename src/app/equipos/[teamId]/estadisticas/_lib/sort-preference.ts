import { cookies } from "next/headers";

import { firstTapDirection, parseStatsSort, type StatsSortColumn, type StatsSortMode } from "@/application/stats/presentation";

/** The season table's order last chosen on this device: a cookie read on the server, never stored on the account. */
export const STATS_SORT_COOKIE = "stats-sort";

/** True for `manual` and for a column code with or without a direction; the one gate before a value is stored. */
export function isStatsSortCode(value: unknown): value is string {
  return typeof value === "string" && (value === "manual" || parseStatsSort(value).column !== "manual");
}

/** What tapping a column header does: a new column starts at its first-tap direction, the active one reverses. */
export function nextStatsSort(current: StatsSortMode, column: StatsSortColumn): StatsSortMode {
  if (current.column !== column) return { column, direction: firstTapDirection(column) };
  return { column, direction: current.direction === "asc" ? "desc" : "asc" };
}

/**
 * A `?orden=` value wins (it is how a tap selects an order), then what this device remembers, then the manual order.
 * A value that is present but invalid is the manual order too, never an error (TS-10).
 */
export async function readStatsSortPreference(param: unknown): Promise<StatsSortMode> {
  if (param !== undefined) return parseStatsSort(param);
  return parseStatsSort((await cookies()).get(STATS_SORT_COOKIE)?.value);
}
