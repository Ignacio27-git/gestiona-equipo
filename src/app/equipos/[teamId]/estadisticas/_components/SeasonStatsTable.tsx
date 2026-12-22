import { setStatsSortAction } from "@/app/equipos/[teamId]/estadisticas/actions";
import { nextStatsSort } from "@/app/equipos/[teamId]/estadisticas/_lib/sort-preference";
import {
  formatAverageMinutes,
  formatNumbers,
  statsSortCode,
  totalMinutes,
  type SeasonStatsRow,
  type StatsSortColumn,
  type StatsSortMode,
} from "@/application/stats/presentation";

const EMPTY_MESSAGE = "Todavía no hay partidos terminados. Las estadísticas aparecen cuando termina el primero.";

const SORTABLE: readonly { readonly column: StatsSortColumn; readonly label: string; readonly align: "left" | "right" }[] = [
  { column: "name", label: "Nombre", align: "left" },
  { column: "matches", label: "Partidos", align: "right" },
  { column: "minutes", label: "Minutos", align: "right" },
  { column: "average", label: "Media", align: "right" },
  { column: "goals", label: "Goles", align: "right" },
];

type SeasonStatsTableProps = {
  teamId: string;
  rows: readonly SeasonStatsRow[];
  sort: StatsSortMode;
  /** No finished match fed the table yet: say so instead of leaving a table of zeros unexplained. */
  empty: boolean;
};

function ariaSort(sort: StatsSortMode, column: StatsSortColumn): "ascending" | "descending" | "none" {
  if (sort.column !== column) return "none";
  return sort.direction === "asc" ? "ascending" : "descending";
}

function SortHeader({ column, label, align, sort }: (typeof SORTABLE)[number] & { sort: StatsSortMode }) {
  const direction = sort.column === "manual" || sort.column !== column ? null : sort.direction;
  const isName = column === "name";
  return (
    <th
      scope="col"
      aria-sort={ariaSort(sort, column)}
      className={`${isName ? "sticky left-0 z-10 bg-board text-left" : align === "right" ? "text-right" : "text-left"} border-b-2 border-ink font-bold`}
    >
      <button
        type="submit"
        name="orden"
        value={statsSortCode(nextStatsSort(sort, column))}
        className={`type-label inline-flex min-h-11 min-w-11 items-center gap-1 px-2 font-bold ${align === "right" ? "justify-end" : "justify-start"} ${direction === null ? "" : "underline"}`}
      >
        <span>{label}</span>
        {direction === null ? null : <span aria-hidden="true">{direction === "asc" ? "▲" : "▼"}</span>}
      </button>
    </th>
  );
}

function StatsRow({ row }: { row: SeasonStatsRow }) {
  return (
    <tr className="border-b border-line">
      <th scope="row" className="sticky left-0 z-10 bg-board px-2 py-2 text-left font-normal">
        <span className="type-body block min-w-28 break-words">{row.name}</span>
        {row.kind === "guest" ? <span className="type-label text-ink-2">Invitado</span> : null}
        {row.kind === "archived" ? <span className="type-label text-ink-2">Archivado</span> : null}
      </th>
      <td className="type-body whitespace-nowrap px-2 py-2">{formatNumbers(row.numbers)}</td>
      <td className="type-body px-2 py-2 text-right tabular-nums">{row.matchesPlayed}</td>
      <td className="type-body px-2 py-2 text-right tabular-nums">{totalMinutes(row.seconds)}</td>
      <td className="type-body px-2 py-2 text-right tabular-nums">{formatAverageMinutes(row)}</td>
      <td className="type-body px-2 py-2 text-right font-bold tabular-nums">{row.goals}</td>
    </tr>
  );
}

/**
 * The season table of the coach. Every sortable header is a submit button of one form: pressing it stores the order on
 * this device and reloads the table, so it works without JavaScript. Only the squad block follows the order; archived
 * players and guests always come last (TS-9). On a narrow screen the table scrolls sideways and the name stays in view.
 */
export function SeasonStatsTable({ teamId, rows, sort, empty }: SeasonStatsTableProps) {
  const [name, ...others] = SORTABLE;
  return (
    <div className="flex flex-col gap-3">
      {empty ? <p className="type-body text-ink-2">{EMPTY_MESSAGE}</p> : null}
      {rows.length === 0 ? null : (
        <form action={setStatsSortAction}>
          <input type="hidden" name="teamId" value={teamId} />
          <div role="region" aria-label="Estadísticas de la temporada" tabIndex={0} className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <SortHeader {...name!} sort={sort} />
                  <th scope="col" className="type-label border-b-2 border-ink px-2 text-left font-bold">
                    Números
                  </th>
                  {others.map((header) => (
                    <SortHeader key={header.column} {...header} sort={sort} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <StatsRow key={`${row.kind}:${row.key}`} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        </form>
      )}
    </div>
  );
}
