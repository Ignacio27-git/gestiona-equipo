import { cleanup, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { teamDetailsFor, currentViewer, notFound, redirect } = vi.hoisted(() => ({
  teamDetailsFor: vi.fn(),
  currentViewer: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ teamDetailsFor, currentViewer }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/equipos/[teamId]/actions", () => ({
  addKitAction: vi.fn(),
  renameKitAction: vi.fn(),
  archiveKitAction: vi.fn(),
  restoreKitAction: vi.fn(),
}));

import TeamHubPage from "@/app/equipos/[teamId]/page";

const FORMAT = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 30,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } },
};
const TEAM = {
  id: "t1",
  name: "Benjamín A",
  format: FORMAT,
  kits: [
    { id: "k-home", name: "Home" },
    { id: "k-away", name: "Away" },
  ],
  archivedKits: [],
};

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ teamId: "t1" }), searchParams: Promise.resolve(search) } as PageProps<"/equipos/[teamId]">;
  return render(await TeamHubPage(props));
}

describe("team hub page", () => {
  beforeEach(() => {
    teamDetailsFor.mockReset();
    currentViewer.mockReset();
    redirect.mockClear();
    notFound.mockClear();
    currentViewer.mockResolvedValue({ userId: "c", isClubAdmin: false });
  });

  it("shows the team, its format and a way into the squad and the kits", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Benjamín A" })).toBeInTheDocument();
    expect(screen.getByText("Fútbol 7 · 2 × 30 min")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Plantilla" })).toHaveAttribute("href", "/equipos/t1/plantilla");
    expect(screen.getByRole("link", { name: "Partidos" })).toHaveAttribute("href", "/equipos/t1/partidos");
    const kits = screen.getByRole("list", { name: "Equipaciones" });
    expect(within(kits).getAllByRole("listitem")).toHaveLength(2);
    expect(teamDetailsFor).toHaveBeenCalledWith("t1");
  });

  it("links to the season stats right after the matches (S-TS-17)", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    await renderPage();

    expect(screen.getByRole("link", { name: "Estadísticas" })).toHaveAttribute("href", "/equipos/t1/estadisticas");
    const labels = within(screen.getByRole("navigation", { name: "Gestión del equipo" }))
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(labels.slice(0, 3)).toEqual(["Plantilla", "Partidos", "Estadísticas"]);
  });

  it("links to the family link page for coaches and admins alike (FL-9)", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });
    await renderPage();
    expect(screen.getByRole("link", { name: "Enlace para familias" })).toHaveAttribute("href", "/equipos/t1/familias");

    cleanup();
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });
    await renderPage();
    expect(screen.getByRole("link", { name: "Enlace para familias" })).toHaveAttribute("href", "/equipos/t1/familias");
  });

  it("offers the format page to the club admin only (TFS-2)", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });
    const coach = await renderPage();
    expect(screen.queryByRole("link", { name: "Formato y reglas" })).toBeNull();
    coach.unmount();

    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });
    await renderPage();
    expect(screen.getByRole("link", { name: "Formato y reglas" })).toHaveAttribute("href", "/equipos/t1/formato");
  });

  it("asks a legacy team without kits to add the first one (S-SMU-8)", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: { ...TEAM, kits: [] } });

    await renderPage();

    expect(screen.getByRole("heading", { name: "Este equipo todavía no tiene equipaciones" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Añadir equipación" })).toBeInTheDocument();
  });

  it("asks to confirm archiving the kit named in the URL and ignores a made-up confirmation", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });
    const confirming = await renderPage({ confirmar: "archivar", equipacion: "k-away" });
    expect(screen.getByRole("group", { name: "Confirmar archivo" })).toBeInTheDocument();
    confirming.unmount();

    await renderPage({ confirmar: "borrar", equipacion: "k-away" });
    expect(screen.queryByRole("group", { name: "Confirmar archivo" })).toBeNull();
  });

  it("shows archived kits so they can be restored, and the duplicate-name refusal of a restore (2.7)", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: { ...TEAM, archivedKits: [{ id: "k-old", name: "Retro" }] } });

    await renderPage({ error: "equipacion-repetida" });

    expect(screen.getByRole("alert")).toHaveTextContent("Ya hay una equipación activa con ese nombre.");
    const archived = screen.getByRole("list", { name: "Equipaciones archivadas" });
    expect(within(archived).getByText("Retro")).toBeInTheDocument();
    expect(within(archived).getByRole("button", { name: "Recuperar" })).toBeInTheDocument();
  });

  it("shows the notice and the closed error codes, and nothing for an unknown one", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    const saved = await renderPage({ aviso: "archivado" });
    expect(screen.getByRole("status")).toHaveTextContent("Archivado. Puedes recuperarlo desde Archivados.");
    saved.unmount();

    const refused = await renderPage({ error: "ultima-equipacion" });
    expect(screen.getByRole("alert")).toHaveTextContent("El equipo necesita al menos una equipación activa.");
    refused.unmount();

    await renderPage({ error: "<b>x</b>" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("answers 404 for a team the viewer cannot see and sends a visitor without session to login", async () => {
    teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("shows a failure message when the team cannot be loaded", async () => {
    teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación. Inténtalo de nuevo.");
  });
});
