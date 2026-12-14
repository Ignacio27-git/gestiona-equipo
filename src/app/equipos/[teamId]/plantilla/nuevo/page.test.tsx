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
vi.mock("@/app/equipos/[teamId]/plantilla/actions", () => ({ savePlayerAction: vi.fn(), archivePlayerAction: vi.fn() }));

import NewPlayerPage from "@/app/equipos/[teamId]/plantilla/nuevo/page";

const FORMAT = { playersOnField: 7, periods: 2, periodMinutes: 30, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };
const TEAM = { id: "t1", name: "Benjamín A", format: FORMAT, kits: [{ id: "k-home", name: "Home" }], archivedKits: [] };

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ teamId: "t1" }), searchParams: Promise.resolve(search) } as PageProps<"/equipos/[teamId]/plantilla/nuevo">;
  return render(await NewPlayerPage(props));
}

describe("new player page", () => {
  beforeEach(() => {
    teamDetailsFor.mockReset();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("shows the empty form with a number field per kit and a way back", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Añadir jugador" })).toBeInTheDocument();
    expect(screen.getByLabelText("Dorsal · Home")).toHaveValue("");
    expect(screen.getByRole("link", { name: "Volver a la plantilla" })).toHaveAttribute("href", "/equipos/t1/plantilla");
  });

  it("shows a closed error code after a refused save, and ignores a made-up one", async () => {
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });

    const refused = await renderPage({ error: "jugador-nombre-obligatorio" });
    expect(screen.getByRole("alert")).toHaveTextContent("Escribe el nombre del jugador.");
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
