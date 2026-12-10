import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { teamDetailsFor, squadPlayerFor, notFound, redirect } = vi.hoisted(() => ({
  teamDetailsFor: vi.fn(),
  squadPlayerFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ teamDetailsFor, squadPlayerFor }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/equipos/[teamId]/plantilla/actions", () => ({ savePlayerAction: vi.fn(), archivePlayerAction: vi.fn() }));

import EditPlayerPage from "@/app/equipos/[teamId]/plantilla/[playerId]/page";

const FORMAT = { playersOnField: 7, periods: 2, periodMinutes: 30, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };
const TEAM = { id: "t1", name: "Benjamín A", format: FORMAT, kits: [{ id: "k-home", name: "Home" }], archivedKits: [] };
const LUCIA = { id: "p1", teamId: "t1", name: "Lucía", position: "MID", shirtNumbers: { "k-home": 7 } };

async function renderPage(search: Record<string, string> = {}) {
  const props = {
    params: Promise.resolve({ teamId: "t1", playerId: "p1" }),
    searchParams: Promise.resolve(search),
  } as PageProps<"/equipos/[teamId]/plantilla/[playerId]">;
  return render(await EditPlayerPage(props));
}

describe("edit player page", () => {
  beforeEach(() => {
    teamDetailsFor.mockReset();
    squadPlayerFor.mockReset();
    redirect.mockClear();
    notFound.mockClear();
    teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });
  });

  it("shows the player's data in the form and asks for it by team and player id", async () => {
    squadPlayerFor.mockResolvedValue({ ok: true, value: LUCIA });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Lucía" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Lucía");
    expect(screen.getByLabelText("Medio")).toBeChecked();
    expect(screen.getByLabelText("Dorsal · Home")).toHaveValue("7");
    expect(squadPlayerFor).toHaveBeenCalledWith({ teamId: "t1", playerId: "p1" });
    expect(screen.getByRole("link", { name: "Volver a la plantilla" })).toHaveAttribute("href", "/equipos/t1/plantilla");
  });

  it("answers 404 for a player that does not exist or a team the viewer cannot see", async () => {
    squadPlayerFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    squadPlayerFor.mockResolvedValue({ ok: true, value: LUCIA });
    teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("sends a visitor without a session to login", async () => {
    squadPlayerFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("shows a closed error code after a refused save", async () => {
    squadPlayerFor.mockResolvedValue({ ok: true, value: LUCIA });

    await renderPage({ error: "dorsal-invalido" });

    expect(screen.getByRole("alert")).toHaveTextContent("Dorsal: un número entero entre 1 y 99.");
  });
});
