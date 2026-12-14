import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { renderMinutesReportPdf } = vi.hoisted(() => ({ renderMinutesReportPdf: vi.fn() }));
vi.mock("@/infrastructure/pdf", () => ({ renderMinutesReportPdf }));

import { ReportButton } from "@/app/equipos/[teamId]/partidos/[matchId]/_components/ReportButton";
import type { MinutesReport } from "@/application/match/minutes-report";

const REPORT: MinutesReport = {
  fileName: "benjamin-a-vs-betis-2026-12-13.pdf",
  title: "Informe de minutos",
  scoreLine: "Benjamín A 3 – 2 Betis",
  details: [],
  columns: ["Dorsal", "Jugador", "1ª P", "Total"],
  rows: [["7", "Lucas", "10:30", "10:30"]],
  legend: "POR = portero · INV = invitado",
};

type NavigatorStub = { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> };

function stubNavigator(stub: NavigatorStub) {
  for (const key of ["canShare", "share"] as const) {
    Object.defineProperty(navigator, key, { configurable: true, writable: true, value: stub[key] });
  }
}

const settle = () => act(async () => void (await Promise.resolve()));

let clicked: string[];

beforeEach(() => {
  clicked = [];
  renderMinutesReportPdf.mockReset();
  renderMinutesReportPdf.mockResolvedValue(new Blob(["%PDF-1.3"], { type: "application/pdf" }));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push(this.download);
  });
  URL.createObjectURL = vi.fn(() => "blob:report");
  URL.revokeObjectURL = vi.fn();
  stubNavigator({});
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (navigator as NavigatorStub).canShare;
  delete (navigator as NavigatorStub).share;
});

describe("ReportButton", () => {
  test("while the file is being made it says so and nothing can be shared or downloaded (S2.7d)", () => {
    renderMinutesReportPdf.mockReturnValue(new Promise(() => {}));

    render(<ReportButton report={REPORT} />);

    expect(screen.getByRole("status")).toHaveTextContent("Preparando informe…");
    expect(screen.getByRole("button", { name: "Descargar PDF" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Compartir informe" })).toBeNull();
  });

  test("when the file cannot be made it shows the error and no buttons, not a spinner (S2.7e)", async () => {
    renderMinutesReportPdf.mockRejectedValue(new Error("boom"));

    render(<ReportButton report={REPORT} />);
    await settle();

    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo generar el informe");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  test("ready without file sharing: only Descargar PDF, which saves the file under its name (S2.7c)", async () => {
    render(<ReportButton report={REPORT} />);
    await settle();

    expect(renderMinutesReportPdf).toHaveBeenCalledWith(REPORT);
    expect(screen.queryByRole("button", { name: "Compartir informe" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Descargar PDF" }));

    expect(clicked).toEqual(["benjamin-a-vs-betis-2026-12-13.pdf"]);
  });

  test("ready with file sharing: both actions, and Compartir informe shares the generated pdf once (S2.7a)", async () => {
    const share = vi.fn(async () => undefined);
    stubNavigator({ canShare: () => true, share });

    render(<ReportButton report={REPORT} />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Compartir informe" }));

    expect(screen.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
    expect(share).toHaveBeenCalledTimes(1);
    const [data] = share.mock.calls[0] as unknown as [{ files: File[] }];
    expect(data.files).toHaveLength(1);
    expect(data.files[0]?.name).toBe("benjamin-a-vs-betis-2026-12-13.pdf");
    expect(data.files[0]?.type).toBe("application/pdf");
    expect(clicked).toEqual([]);
  });

  test("cancelling the share sheet shows no error and downloads nothing (S2.7b)", async () => {
    stubNavigator({
      canShare: () => true,
      share: vi.fn(async () => {
        throw new DOMException("Share canceled", "AbortError");
      }),
    });

    render(<ReportButton report={REPORT} />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Compartir informe" }));
    await settle();

    expect(screen.queryByRole("alert")).toBeNull();
    expect(clicked).toEqual([]);
  });

  test("a share that fails for another reason falls back to the download", async () => {
    stubNavigator({
      canShare: () => true,
      share: vi.fn(async () => {
        throw new DOMException("Not allowed", "NotAllowedError");
      }),
    });

    render(<ReportButton report={REPORT} />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Compartir informe" }));
    await settle();

    expect(clicked).toEqual(["benjamin-a-vs-betis-2026-12-13.pdf"]);
  });

  test("a changed report is generated again and the new file is the one offered (S2.12c)", async () => {
    const { rerender } = render(<ReportButton report={REPORT} />);
    await settle();

    const corrected = { ...REPORT, fileName: "benjamin-a-vs-betis-2026-12-14.pdf", scoreLine: "Benjamín A 4 – 2 Betis" };
    rerender(<ReportButton report={corrected} />);
    expect(screen.getByRole("status")).toHaveTextContent("Preparando informe…");
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Descargar PDF" }));

    expect(renderMinutesReportPdf).toHaveBeenCalledTimes(2);
    expect(clicked).toEqual(["benjamin-a-vs-betis-2026-12-14.pdf"]);
  });
});
