import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { teamDetailsFor, notFound, redirect } = vi.hoisted(() => ({
  teamDetailsFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ teamDetailsFor }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/equipos/[teamId]/partidos/actions", () => ({ saveMatchAction: vi.fn(), archiveMatchAction: vi.fn() }));

import NewMatchPage from "@/app/equipos/[teamId]/partidos/nuevo/page";

const FORMAT = { playersOnField: 7, periods: 2, periodMinutes: 25, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };
const TEAM = { id: "t1", name: "Benjamín A", format: FORMAT, kits: [{ id: "k-home", name: "Home" }], archivedKits: [] };

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ teamId: "t1" }), searchParams: Promise.resolve(search) } as PageProps<"/equipos/[teamId]/partidos/nuevo">;
  return render(await NewMatchPage(props));
}

describe("new match page", () => {
  beforeEach(() => {
    teamDetailsFor.mockReset();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("shows the empty form with the team format and its only kit preselected, and a way back", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Añadir partido" })).toBeInTheDocument();
    expect(screen.getByLabelText("Rival")).toHaveValue("");
    expect(screen.getByLabelText("Minutos por periodo")).toHaveValue("25");
    expect(screen.getByLabelText("Home")).toBeChecked();
    expect(screen.getByRole("link", { name: "Volver a los partidos" })).toHaveAttribute("href", "/equipos/t1/partidos");
  });

  it("shows a closed error code after a refused save, and ignores a made-up one", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    const refused = await renderPage({ error: "hora-inexistente" });
    expect(screen.getByRole("alert")).toHaveTextContent("Esa hora no existe ese día por el cambio de hora.");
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
});
