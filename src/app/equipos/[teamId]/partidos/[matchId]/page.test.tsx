import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { matchFor, matchReportFor, notFound, redirect, renderMinutesReportPdf } = vi.hoisted(() => ({
  matchFor: vi.fn(),
  matchReportFor: vi.fn(),
  renderMinutesReportPdf: vi.fn(async () => new Blob(["%PDF-1.3"], { type: "application/pdf" })),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ matchFor, matchReportFor }));
vi.mock("@/infrastructure/pdf", () => ({ renderMinutesReportPdf }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/_pwa/OfflineWarmup", () => ({
  OfflineWarmup: ({ revision }: { revision?: number }) => <span data-testid="offline-warmup" data-revision={revision ?? ""} />,
}));
vi.mock("@/app/_pwa/PendingUploadNotice", () => ({
  PendingUploadNotice: ({ matchId }: { matchId: string }) => <span data-testid="pending-upload-notice" data-match={matchId} />,
}));
vi.mock("@/app/equipos/[teamId]/partidos/actions", () => ({
  saveMatchAction: vi.fn(),
  archiveMatchAction: vi.fn(),
  restoreMatchAction: vi.fn(),
}));

import MatchPage from "@/app/equipos/[teamId]/partidos/[matchId]/page";

const FORMAT = { playersOnField: 7, periods: 2, periodMinutes: 25, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };
const TEAM = {
  id: "t1",
  name: "Benjamín A",
  format: FORMAT,
  kits: [{ id: "k-home", name: "Home" }],
  archivedKits: [{ id: "k-old", name: "Retro" }],
};
const MATCH = {
  id: "m1",
  teamId: "t1",
  opponent: "Betis",
  isHome: false,
  kitId: "k-old",
  date: "2026-12-20",
  kickoffAt: Date.parse("2026-12-20T15:00:00Z"),
  round: 7,
  competition: "Liga",
  format: { ...FORMAT, periodMinutes: 20 },
};

async function renderPage(search: Record<string, string> = {}) {
  const props = {
    params: Promise.resolve({ teamId: "t1", matchId: "m1" }),
    searchParams: Promise.resolve(search),
  } as PageProps<"/equipos/[teamId]/partidos/[matchId]">;
  return render(await MatchPage(props));
}

describe("match page", () => {
  it("keeps the live console and the lineup ready offline while it is open", async () => {
    matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived: false } });
    await renderPage();
    expect(screen.getByTestId("offline-warmup")).toBeInTheDocument();
  });

  beforeEach(() => {
    matchFor.mockReset();
    matchReportFor.mockReset();
    matchReportFor.mockResolvedValue({ ok: true, value: { kind: "not-ended" } });
    renderMinutesReportPdf.mockClear();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("shows the pending-upload notice for the match of the route (ES-12, S29)", async () => {
    matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived: false } });
    await renderPage();
    expect(screen.getByTestId("pending-upload-notice")).toHaveAttribute("data-match", "m1");
  });

  it("shows the pending-upload notice on an archived match too, where the report still lives", async () => {
    matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived: true } });
    await renderPage();
    expect(screen.getByTestId("pending-upload-notice")).toHaveAttribute("data-match", "m1");
  });

  it("is the edit form of an active match, with its own snapshot and a way to archive it", async () => {
    matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived: false } });

    await renderPage();

    expect(matchFor).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1" });
    expect(screen.getByRole("heading", { level: 1, name: "Betis" })).toBeInTheDocument();
    expect(screen.getByLabelText("Rival")).toHaveValue("Betis");
    expect(screen.getByLabelText("Minutos por periodo")).toHaveValue("20");
    expect(screen.getByLabelText("Retro")).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar partido" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archivar partido" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Recuperar partido" })).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a los partidos" })).toHaveAttribute("href", "/equipos/t1/partidos");
    expect(screen.getByRole("link", { name: "Alineación y directo" })).toHaveAttribute("href", "/equipos/t1/partidos/m1/directo");
  });

  it("is read-only when archived: the details and Recuperar, no form to edit", async () => {
    matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived: true } });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Betis" })).toBeInTheDocument();
    expect(screen.getByText("Este partido está archivado. Recupéralo para poder editarlo.")).toBeInTheDocument();
    expect(screen.getByText("dom, 20 dic · 16:00")).toBeInTheDocument();
    expect(screen.getByText("Visitante")).toBeInTheDocument();
    expect(screen.getByText("Retro")).toBeInTheDocument();
    expect(screen.getByText("Jornada 7")).toBeInTheDocument();
    expect(screen.getByText("Liga")).toBeInTheDocument();
    expect(screen.getByText("Fútbol 7 · 2 × 20 min")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Recuperar partido" })).toHaveAttribute("type", "submit");
    expect(screen.queryByLabelText("Rival")).toBeNull();
    expect(screen.queryByRole("button", { name: "Guardar partido" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Archivar partido" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Alineación y directo" })).toBeNull();
  });

  it("leaves out what an archived match does not have", async () => {
    matchFor.mockResolvedValue({
      ok: true,
      value: { team: TEAM, match: { ...MATCH, kitId: null, round: null, competition: null, kickoffAt: null }, archived: true },
    });

    await renderPage();

    expect(screen.getByText("dom, 20 dic · Hora por confirmar")).toBeInTheDocument();
    expect(screen.queryByText(/Jornada/)).toBeNull();
    expect(screen.queryByText("Liga")).toBeNull();
    expect(screen.queryByText("Retro")).toBeNull();
  });

  describe("minutes report (step 1.10)", () => {
    const REPORT = {
      fileName: "benjamin-a-vs-betis-2026-12-20.pdf",
      title: "Informe de minutos",
      scoreLine: "Benjamín A 3 – 2 Betis",
      details: ["domingo, 20 de diciembre de 2026 · 16:00"],
      columns: ["Dorsal", "Jugador", "1ª P", "2ª P", "Total"],
      rows: [["7", "Lucas", "10:30", "10:30", "21:00"]],
      legend: "POR = portero · INV = invitado",
    };

    it.each([
      ["an active", false],
      ["an archived", true],
    ])("offers the report of %s match that is over, with its score", async (_name, archived) => {
      matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived } });
      matchReportFor.mockResolvedValue({ ok: true, value: { kind: "ready", report: REPORT } });

      await renderPage();

      expect(matchReportFor).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1" });
      const section = screen.getByRole("region", { name: "Informe de minutos" });
      expect(section).toHaveTextContent("Benjamín A 3 – 2 Betis");
      expect(await within(section).findByRole("button", { name: "Descargar PDF" })).toBeEnabled();
      expect(renderMinutesReportPdf).toHaveBeenCalledWith(REPORT);
    });

    it.each([
      ["an active", false],
      ["an archived", true],
    ])("shows no report for %s match that has not been played to the end", async (_name, archived) => {
      matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived } });

      await renderPage();

      expect(matchReportFor).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("region", { name: "Informe de minutos" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Descargar PDF" })).toBeNull();
      expect(renderMinutesReportPdf).not.toHaveBeenCalled();
    });

    it("keeps the page working when the report cannot be loaded", async () => {
      matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived: false } });
      matchReportFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

      await renderPage();

      expect(screen.getByRole("heading", { level: 1, name: "Betis" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Informe de minutos" })).toBeNull();
    });
  });

  it("shows a closed error code after a refused save, and ignores a made-up one", async () => {
    matchFor.mockResolvedValue({ ok: true, value: { team: TEAM, match: MATCH, archived: false } });

    const refused = await renderPage({ error: "jornada-invalida" });
    expect(screen.getByRole("alert")).toHaveTextContent("Jornada: un número entero entre 1 y 99, o déjala vacía.");
    refused.unmount();

    await renderPage({ error: "<b>x</b>" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("answers 404 for an unknown match or a team the viewer cannot see, and login without a session (S7.3, S13.3)", async () => {
    matchFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    matchFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("shows a failure message when the match cannot be loaded", async () => {
    matchFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación. Inténtalo de nuevo.");
  });
});
