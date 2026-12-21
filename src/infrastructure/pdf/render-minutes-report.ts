import type { MinutesReport } from "@/application/match/minutes-report";

const MARGIN = 15;
const FONT = "helvetica";
const GRAY = 90;

/** jsPDF-AutoTable keeps the last table's geometry on the document it drew on. */
interface DocWithTable {
  lastAutoTable?: { finalY: number };
}

type PdfLibraries = readonly [typeof import("jspdf"), typeof import("jspdf-autotable")];

let libraries: Promise<PdfLibraries> | null = null;

/** The one place the libraries are imported: the first call starts the download, later ones share it. A failure is not remembered. */
export function loadPdfLibraries(): Promise<PdfLibraries> {
  libraries ??= Promise.all([import("jspdf"), import("jspdf-autotable")]).catch((error: unknown) => {
    libraries = null;
    throw error;
  });
  return libraries;
}

/** Starts loading the libraries ahead of time (idle, online) so their chunks are stored for offline use. Never rejects. */
export function preloadPdfLibrary(): Promise<void> {
  return loadPdfLibraries().then(
    () => undefined,
    () => undefined,
  );
}

/**
 * Lays a minutes report out as an A4 portrait PDF with the 14 standard fonts only (D-40). The libraries are loaded
 * here, on demand, so they never reach the initial bundle of the screens that offer the report.
 */
export async function renderMinutesReportPdf(report: MinutesReport): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await loadPdfLibraries();
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const textWidth = pageWidth - MARGIN * 2;

  let y = MARGIN + 6;
  doc.setFont(FONT, "bold").setFontSize(20).setTextColor(0);
  doc.text(report.title, MARGIN, y);

  y += 9;
  doc.setFontSize(14);
  y = writeLines(doc, report.scoreLine, y, textWidth, 6);

  doc.setFont(FONT, "normal").setFontSize(10).setTextColor(GRAY);
  for (const detail of report.details) y = writeLines(doc, detail, y + 1, textWidth, 5);

  const timeColumns = report.columns.length - 2;
  autoTable(doc, {
    startY: y + 5,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN },
    head: [report.columns.slice()],
    body: report.rows.map((row) => row.slice()),
    theme: "striped",
    styles: { font: FONT, fontSize: 10, cellPadding: 2, textColor: 20, overflow: "linebreak" },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: "bold", halign: "center" },
    columnStyles: {
      0: { halign: "center", cellWidth: 16 },
      1: { halign: "left" },
      ...Object.fromEntries(Array.from({ length: timeColumns }, (_, index) => [index + 2, { halign: "center", cellWidth: 20 }])),
    },
    showHead: "everyPage",
  });

  const tableEnd = (doc as unknown as DocWithTable).lastAutoTable?.finalY ?? y;
  let legendY = tableEnd + 7;
  if (legendY > pageHeight - MARGIN) {
    doc.addPage();
    legendY = MARGIN + 4;
  }
  doc.setFont(FONT, "normal").setFontSize(9).setTextColor(GRAY);
  doc.text(report.legend, MARGIN, legendY);

  return doc.output("blob");
}

/** Writes wrapped text and returns the y of the next line. */
function writeLines(
  doc: { splitTextToSize(text: string, width: number): string[]; text(text: string[], x: number, y: number): unknown },
  text: string,
  y: number,
  width: number,
  lineHeight: number,
): number {
  const lines = doc.splitTextToSize(text, width);
  doc.text(lines, MARGIN, y);
  return y + lines.length * lineHeight;
}
