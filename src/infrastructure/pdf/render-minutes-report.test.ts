// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { MinutesReport } from "@/application/match/minutes-report";
import type { MinutesReportRenderer } from "@/application/match/report-renderer";

import { preloadPdfLibrary, renderMinutesReportPdf } from "./index";
import { loadPdfLibraries } from "./render-minutes-report";

const REPORT: MinutesReport = {
  fileName: "benjamin-a-vs-atletico-guejar-2026-12-13.pdf",
  title: "Informe de minutos",
  scoreLine: "Benjamín A 3 – 2 Atlético Güéjar",
  details: ["domingo, 13 de diciembre de 2026 · 10:30", "4ª Andaluza · Jornada 12"],
  columns: ["Dorsal", "Jugador", "1ª P", "2ª P", "Total"],
  rows: [
    ["7", "Lucas Pérez (POR)", "10:30", "10:30", "21:00"],
    ["—", "Invitado Uno (INV)", "00:00", "05:30", "05:30"],
  ],
  legend: "POR = portero · INV = invitado",
};

/** Standard fonts and no compression: the text of every cell sits in the bytes as `(text) Tj`. */
async function pdfText(blob: Blob): Promise<string> {
  return Buffer.from(await blob.arrayBuffer()).toString("latin1");
}

describe("renderMinutesReportPdf", () => {
  it("is assignable to the renderer port", () => {
    const port: MinutesReportRenderer = renderMinutesReportPdf;
    expect(port).toBe(renderMinutesReportPdf);
  });

  it("produces a non-empty application/pdf blob that starts with %PDF- (S2.5a)", async () => {
    const blob = await renderMinutesReportPdf(REPORT);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(500);
    expect(Buffer.from(await blob.arrayBuffer()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("is A4 portrait", async () => {
    const text = await pdfText(await renderMinutesReportPdf(REPORT));
    const box = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text);
    expect(Number(box?.[1])).toBeCloseTo(595.28, 1);
    expect(Number(box?.[2])).toBeCloseTo(841.89, 1);
  });

  it("writes the title, score line, details, names, times, marks and legend (S2.5b)", async () => {
    const text = await pdfText(await renderMinutesReportPdf(REPORT));
    for (const fragment of [
      "Informe de minutos",
      "Benjam",
      "Lucas P",
      String.raw`\(POR\)`, // parentheses are escaped inside PDF strings
      String.raw`\(INV\)`,
      "10:30",
      "21:00",
      "05:30",
      "Dorsal",
      "Jugador",
      "Total",
      "POR = portero",
      "INV = invitado",
      "Jornada 12",
    ]) {
      expect(text).toContain(fragment);
    }
  });

  it("writes accented and typographic characters that standard fonts support", async () => {
    const text = await pdfText(await renderMinutesReportPdf(REPORT));
    // WinAnsi bytes: i-acute 0xED, e-acute 0xE9, u-diaeresis 0xFC, en dash 0x96, ordinal 0xAA, middle dot 0xB7, em dash 0x97
    expect(text).toContain("Benjamín A 3 \u0096 2 Atlético Güéjar");
    expect(text).toContain("1ª P");
    expect(text).toContain("2026 · 10:30");
    expect(text).toContain("(\u0097)");
  });

  it("uses only the 14 standard fonts, no embedded font file", async () => {
    const text = await pdfText(await renderMinutesReportPdf(REPORT));
    expect(text).toContain("/BaseFont /Helvetica");
    expect(text).not.toContain("/FontFile");
  });

  it("carries no goals content", async () => {
    const text = await pdfText(await renderMinutesReportPdf(REPORT));
    expect(text).not.toMatch(/Gol rival|Propia puerta|Goles/);
  });

  it("paginates many players and long names without throwing (S2.5c)", async () => {
    const rows = Array.from({ length: 120 }, (_, index) => [
      String(index + 1),
      `Jugador con un nombre bastante largo número ${index + 1} de la plantilla del club (INV)`,
      "10:30",
      "10:30",
      "21:00",
    ]);
    const text = await pdfText(await renderMinutesReportPdf({ ...REPORT, rows }));
    expect(text.match(/\/Type \/Page\b/g)?.length ?? 0).toBeGreaterThan(1);
    expect(text).toContain("número 120");
  });
});

describe("preloadPdfLibrary", () => {
  it("is part of the public entry and resolves once both libraries are loaded", async () => {
    await expect(preloadPdfLibrary()).resolves.toBeUndefined();
  });

  it("shares one memoized load with the renderer (the libraries are imported once)", async () => {
    expect(loadPdfLibraries()).toBe(loadPdfLibraries());
    const [{ jsPDF }, { autoTable }] = await loadPdfLibraries();
    expect(typeof jsPDF).toBe("function");
    expect(typeof autoTable).toBe("function");
  });

  it("never rejects, so an idle call cannot break the page", async () => {
    await expect(Promise.all([preloadPdfLibrary(), preloadPdfLibrary()])).resolves.toEqual([undefined, undefined]);
  });
});
