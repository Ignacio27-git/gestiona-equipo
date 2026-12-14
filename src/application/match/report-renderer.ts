import type { MinutesReport } from "./minutes-report";

/** Port: turns a display-ready report into a PDF. The adapter lives in `@/infrastructure/pdf`. */
export type MinutesReportRenderer = (report: MinutesReport) => Promise<Blob>;
