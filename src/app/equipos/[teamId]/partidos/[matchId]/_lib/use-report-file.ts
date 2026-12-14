import { useEffect, useMemo, useState } from "react";

import type { MinutesReport } from "@/application/match/minutes-report";
import type { MinutesReportRenderer } from "@/application/match/report-renderer";

export type ReportFile = { status: "generating" } | { status: "ready"; file: File } | { status: "failed" };

type Settled = { report: MinutesReport; file: File | null };

/**
 * Renders the report to a PDF `File` as soon as it exists and again whenever it changes, so a later tap can share it
 * inside the user gesture. A result is only offered for the report it was made from, and one that arrives after the
 * report changed (or after unmount) is dropped. No object URL is held here: the download makes and revokes its own.
 */
export function useReportFile(input: MinutesReport, render: MinutesReportRenderer): ReportFile {
  // Identity follows content: the log can be replaced by an equal one (server answer) without a new PDF being needed.
  const content = JSON.stringify(input);
  const report = useMemo(() => JSON.parse(content) as MinutesReport, [content]);
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(() => {
    let current = true;
    render(report).then(
      (blob) => {
        if (current) setSettled({ report, file: new File([blob], report.fileName, { type: "application/pdf" }) });
      },
      () => {
        if (current) setSettled({ report, file: null });
      },
    );
    return () => {
      current = false;
    };
  }, [report, render]);

  if (settled === null || settled.report !== report) return { status: "generating" };
  return settled.file === null ? { status: "failed" } : { status: "ready", file: settled.file };
}
