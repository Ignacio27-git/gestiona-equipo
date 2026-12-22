/** One line of the season table (coach) or of the goals list (families). */
export interface SeasonStatsRow {
  /** Stable key for lists: the player id, or the guest name behind a guest prefix. */
  readonly key: string;
  readonly name: string;
  /** Shirt numbers of the active kits, in kit order; empty for guests and for players without numbers. */
  readonly numbers: readonly number[];
  /** `player`: the active squad; `archived`: an archived player who took part; `guest`: a guest of one or more matches. */
  readonly kind: "player" | "archived" | "guest";
  readonly matchesPlayed: number;
  /** Total playing seconds; minutes are always shown truncated (see {@link totalMinutes}). */
  readonly seconds: number;
  readonly goals: number;
}

export type StatsSortColumn = "name" | "matches" | "minutes" | "average" | "goals";
export type SortDirection = "asc" | "desc";

/** `manual` is the squad's own order; any other mode orders the squad block by one column. */
export type StatsSortMode =
  | { readonly column: "manual" }
  | { readonly column: StatsSortColumn; readonly direction: SortDirection };

const COLUMN_BY_CODE: ReadonlyMap<string, StatsSortColumn> = new Map<string, StatsSortColumn>([
  ["nombre", "name"],
  ["partidos", "matches"],
  ["minutos", "minutes"],
  ["media", "average"],
  ["goles", "goals"],
]);

const CODE_BY_COLUMN: Readonly<Record<StatsSortColumn, string>> = {
  name: "nombre",
  matches: "partidos",
  minutes: "minutos",
  average: "media",
  goals: "goles",
};

/** What a first tap does: the name runs A to Z, a number runs from most to least. */
export function firstTapDirection(column: StatsSortColumn): SortDirection {
  return column === "name" ? "asc" : "desc";
}

/**
 * Reads the `?orden=` value or the cookie. `manual`, a column code (first-tap direction) or a column code with a
 * `-asc` / `-desc` suffix; anything else, of any type, is manual order and never an error (TS-10).
 */
export function parseStatsSort(value: unknown): StatsSortMode {
  if (typeof value !== "string") return { column: "manual" };
  if (value === "manual") return { column: "manual" };
  const match = /^([a-z]+)(?:-(asc|desc))?$/.exec(value);
  const column = match === null ? undefined : COLUMN_BY_CODE.get(match[1] as string);
  if (match === null || column === undefined) return { column: "manual" };
  const direction = match[2] === "asc" || match[2] === "desc" ? match[2] : firstTapDirection(column);
  return { column, direction };
}

/** The canonical, always explicit code of a mode; `parseStatsSort` reads it back to the same mode. */
export function statsSortCode(mode: StatsSortMode): string {
  return mode.column === "manual" ? "manual" : `${CODE_BY_COLUMN[mode.column]}-${mode.direction}`;
}

/** Total minutes shown: whole minutes, truncated like the minutes report (decision 21). */
export function totalMinutes(seconds: number): number {
  return Math.floor(seconds / 60);
}

/** Average whole minutes per match played, truncated; null when the player has no match played. */
export function averageMinutes(row: Pick<SeasonStatsRow, "matchesPlayed" | "seconds">): number | null {
  return row.matchesPlayed === 0 ? null : Math.floor(row.seconds / row.matchesPlayed / 60);
}

/** The average as shown: a dash, never 0, NaN or Infinity, while there is nothing to average. */
export function formatAverageMinutes(row: Pick<SeasonStatsRow, "matchesPlayed" | "seconds">): string {
  const average = averageMinutes(row);
  return average === null ? "—" : String(average);
}

/** Shirt numbers of the active kits as "7 / 10"; empty when there are none. */
export function formatNumbers(numbers: readonly number[]): string {
  return numbers.join(" / ");
}

const byName = (a: SeasonStatsRow, b: SeasonStatsRow): number => a.name.localeCompare(b.name, "es");

/** The number a column sorts by; null means "nothing to compare", which always sorts after any value. */
function sortValue(row: SeasonStatsRow, column: Exclude<StatsSortColumn, "name">): number | null {
  switch (column) {
    case "matches":
      return row.matchesPlayed;
    case "minutes":
      return row.seconds;
    case "average":
      return averageMinutes(row);
    case "goals":
      return row.goals;
  }
}

function compareBy(mode: Exclude<StatsSortMode, { column: "manual" }>): (a: SeasonStatsRow, b: SeasonStatsRow) => number {
  const sign = mode.direction === "asc" ? 1 : -1;
  if (mode.column === "name") return (a, b) => sign * byName(a, b);
  const column = mode.column;
  return (a, b) => {
    const left = sortValue(a, column);
    const right = sortValue(b, column);
    if (left === right) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return sign * (left - right);
  };
}

/**
 * The table order. The squad block (`player` rows) follows `mode` and breaks ties by the order the rows come in
 * (the squad's manual order). Archived players and then guests always come last, each alphabetical, in every sort
 * (TS-9). Never adds, drops or changes a row; the input is not touched.
 */
export function sortSeasonRows(rows: readonly SeasonStatsRow[], mode: StatsSortMode): SeasonStatsRow[] {
  const squad = rows.filter((row) => row.kind === "player");
  const ordered =
    mode.column === "manual"
      ? squad
      : squad
          .map((row, index) => ({ row, index }))
          .sort((a, b) => compareBy(mode)(a.row, b.row) || a.index - b.index)
          .map(({ row }) => row);
  const archived = rows.filter((row) => row.kind === "archived").sort(byName);
  const guests = rows.filter((row) => row.kind === "guest").sort(byName);
  return [...ordered, ...archived, ...guests];
}
