import type { ReactNode, Ref } from "react";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { SUMMARY_LABELS } from "@/app/admin/_messages";
import type { ImportSummary } from "@/application/importer/team-importer";

const ROWS: readonly { label: string; value: (summary: ImportSummary) => number }[] = [
  { label: "Jugadores añadidos", value: (s) => s.playersAdded },
  { label: SUMMARY_LABELS.playersLinked, value: (s) => s.playersLinked },
  { label: "Jugadores omitidos (ya existían)", value: (s) => s.playersSkipped },
  { label: "Partidos añadidos", value: (s) => s.matchesAdded },
  { label: SUMMARY_LABELS.matchesLinked, value: (s) => s.matchesLinked },
  { label: "Partidos omitidos (ya existían)", value: (s) => s.matchesSkipped },
  { label: "Partidos omitidos (sin fecha)", value: (s) => s.fixturesWithoutDate },
];

/**
 * The counts the database returned after an import or a refresh (RR-15, P7): added, linked and skipped rows.
 * The values are the RPC's own, so what is shown is what was written. Names never appear here.
 */
export function ImportSummaryView({
  summary,
  title,
  notice,
  ref,
  children,
}: {
  summary: ImportSummary;
  title: string;
  notice: string;
  /** When given, the region can take focus from code (tabIndex -1), e.g. after the request that produced it. */
  ref?: Ref<HTMLElement>;
  /** Optional actions shown after the counts. */
  children?: ReactNode;
}) {
  return (
    <section ref={ref} tabIndex={ref ? -1 : undefined} aria-label={title} className="flex flex-col gap-3">
      <FormMessage notice={notice} />
      {summary.linksAlreadyRegistered ? (
        <FormMessage notice="Los enlaces ya estaban registrados: se mantienen los guardados y no se han modificado." />
      ) : null}
      <dl className="flex flex-col gap-1">
        {ROWS.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 border-l-4 border-line-strong bg-board-2 px-3 py-2">
            <dt className="type-body">{row.label}</dt>
            <dd className="type-team">{row.value(summary)}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}
