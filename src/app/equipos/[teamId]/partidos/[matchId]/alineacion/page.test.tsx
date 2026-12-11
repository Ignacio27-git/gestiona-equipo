import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { liveMatchFor, notFound, redirect } = vi.hoisted(() => ({
  liveMatchFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ liveMatchFor }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/alineacion/actions", () => ({ addGuestAction: vi.fn() }));

import LineupPage from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/page";

const FORMAT = { playersOnField: 7, periods: 2, periodMinutes: 25, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };
const MATCH = { id: "m1", teamId: "t1", opponent: "Betis", isHome: true, kitId: "k1", date: "2026-12-20", kickoffAt: null, round: null, competition: null, format: FORMAT };
const LOADED = {
  team: { id: "t1", name: "Benjamín A", format: FORMAT, kits: [{ id: "k1", name: "Home" }], archivedKits: [] },
  match: MATCH,
  log: [],
  players: [{ id: "p1", teamId: "t1", name: "Marta", shirtNumbers: { k1: 7 } }],
  archivedPlayers: [],
  guests: [{ id: "g1", name: "Pablo", matchId: "m1", shirtNumber: 12 }],
  renderedAt: 1_000,
};

async function renderPage(search: Record<string, string> = {}) {
  const props = {
    params: Promise.resolve({ teamId: "t1", matchId: "m1" }),
    searchParams: Promise.resolve(search),
  } as PageProps<"/equipos/[teamId]/partidos/[matchId]/alineacion">;
  return render(await LineupPage(props));
}

describe("lineup page", () => {
  beforeEach(() => {
    liveMatchFor.mockReset();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("loads the live match of the route and shows the rival, the squad and the match's guests", async () => {
    liveMatchFor.mockResolvedValue({ ok: true, value: LOADED });

    await renderPage();

    expect(liveMatchFor).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1" });
    expect(screen.getByRole("heading", { level: 1, name: "Alineación · Betis" })).toBeInTheDocument();
    expect(screen.getByText("Marta")).toBeInTheDocument();
    expect(screen.getByText("Pablo")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ir al partido en directo" })).toBeNull();
  });

  it("offers the live match once a lineup is set", async () => {
    liveMatchFor.mockResolvedValue({
      ok: true,
      value: { ...LOADED, log: [{ id: "l", at: 1, type: "lineup-set", starters: ["p1"], bench: [], sequence: 1 }] },
    });

    await renderPage();

    expect(screen.getByRole("link", { name: "Ir al partido en directo" })).toHaveAttribute("href", "/equipos/t1/partidos/m1/directo");
  });

  it("redirects to the live console once a period has started (the call-up is fixed)", async () => {
    liveMatchFor.mockResolvedValue({ ok: true, value: { ...LOADED, log: [{ id: "s", at: 1, type: "period-started", sequence: 1 }] } });

    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/equipos/t1/partidos/m1/directo");
  });

  it("shows a closed error code, ignoring a made-up one", async () => {
    liveMatchFor.mockResolvedValue({ ok: true, value: LOADED });

    const refused = await renderPage({ error: "partido-iniciado" });
    expect(screen.getByRole("alert")).toHaveTextContent("El partido ya ha empezado");
    refused.unmount();

    await renderPage({ error: "<b>x</b>" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("answers 404 for an unknown match, login without a session and a message when unavailable", async () => {
    liveMatchFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    liveMatchFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");

    liveMatchFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });
    await renderPage();
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación.");
  });
});
