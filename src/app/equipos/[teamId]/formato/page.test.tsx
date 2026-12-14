import { render, screen } from "@testing-library/react";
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
vi.mock("@/app/equipos/[teamId]/actions", () => ({ saveFormatAction: vi.fn() }));

import FormatPage from "@/app/equipos/[teamId]/formato/page";

const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const TEAM = {
  id: TEAM_ID,
  name: "Benjamín A",
  format: {
    playersOnField: 7,
    periods: 2,
    periodMinutes: 30,
    substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } },
  },
  kits: [{ id: "k", name: "Home" }],
  archivedKits: [],
};

async function renderPage(search: Record<string, string> = {}, teamId = TEAM_ID) {
  const props = { params: Promise.resolve({ teamId }), searchParams: Promise.resolve(search) } as PageProps<"/equipos/[teamId]/formato">;
  return render(await FormatPage(props));
}

describe("team format page", () => {
  beforeEach(() => {
    teamDetailsFor.mockReset();
    currentViewer.mockReset();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("shows the form and the fixed note to the club admin (S-TFS-5)", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Formato y reglas" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre del equipo")).toHaveValue("Benjamín A");
    expect(screen.getByText("Los partidos ya creados conservan el formato con el que se crearon.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", `/equipos/${TEAM_ID}`);
  });

  it("sends a coach back to the team with a refusal and loads nothing (S-TFS-6)", async () => {
    currentViewer.mockResolvedValue({ userId: "c", isClubAdmin: false });

    await expect(renderPage()).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM_ID}?error=sin-permiso`);
    expect(teamDetailsFor).not.toHaveBeenCalled();
  });

  it("sends a visitor without session to login and treats a malformed id as 404", async () => {
    currentViewer.mockResolvedValue(null);
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");

    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });
    await expect(renderPage({}, "../admin")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(teamDetailsFor).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown team and shows the notice or error of the last save", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });
    teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });
    const saved = await renderPage({ aviso: "guardado" });
    expect(screen.getByRole("status")).toHaveTextContent("Cambios guardados.");
    saved.unmount();

    await renderPage({ error: "periodos-invalido" });
    expect(screen.getByRole("alert")).toHaveTextContent("Periodos: un número entero entre 1 y 4.");
  });
});
