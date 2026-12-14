"use client";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { canShareFile, downloadFile, shareFile } from "@/app/equipos/[teamId]/partidos/[matchId]/_lib/share-file";
import { useReportFile } from "@/app/equipos/[teamId]/partidos/[matchId]/_lib/use-report-file";
import type { MinutesReport } from "@/application/match/minutes-report";
import { renderMinutesReportPdf } from "@/infrastructure/pdf";

type ReportButtonProps = { report: MinutesReport };

/**
 * The actions of a finished match's minutes report. The PDF is made as soon as the report exists (and again when it
 * changes) so that sharing happens inside the tap; the PDF library itself loads only then. «Compartir informe» shows
 * only where the browser can share files, «Descargar PDF» always. Closing the share sheet is not an error.
 */
export function ReportButton({ report }: ReportButtonProps) {
  const generated = useReportFile(report, renderMinutesReportPdf);

  if (generated.status === "failed") {
    return (
      <p role="alert" className="type-body border-l-4 border-magnet bg-board-2 px-3 py-2">
        No se pudo generar el informe
      </p>
    );
  }

  if (generated.status === "generating") {
    return (
      <div className="flex flex-col gap-2">
        <p role="status" className="type-label text-ink-2">
          Preparando informe…
        </p>
        <ActionButton tone="outline" label="Descargar PDF" disabled />
      </div>
    );
  }

  const { file } = generated;
  return (
    <div className="flex flex-col gap-2">
      {canShareFile(file) ? <ActionButton tone="primary" label="Compartir informe" onPress={() => void shareFile(file)} /> : null}
      <ActionButton tone="outline" label="Descargar PDF" onPress={() => downloadFile(file)} />
    </div>
  );
}
