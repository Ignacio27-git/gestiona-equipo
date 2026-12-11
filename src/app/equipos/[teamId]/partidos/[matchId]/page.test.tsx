import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { matchFor, notFound, redirect } = vi.hoisted(() => ({
  matchFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ matchFor }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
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
  beforeEach(() => {
    matchFor.mockReset();
    redirect.mockClear();
    notFound.mockClear();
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
