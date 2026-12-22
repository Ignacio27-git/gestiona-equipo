import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { teamSeasonStatsFor, notFound, redirect, cookieStore } = vi.hoisted(() => ({
  teamSeasonStatsFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
  cookieStore: { get: vi.fn() },
}));
vi.mock("@/composition", () => ({ teamSeasonStatsFor }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("@/app/equipos/[teamId]/estadisticas/actions", () => ({ setStatsSortAction: vi.fn() }));

import SeasonStatsPage from "@/app/equipos/[teamId]/estadisticas/page";

const TEAM = { id: "t1", name: "Benjamín A" };
const row = (name: string, extra: Record<string, unknown> = {}) => ({
  key: name,
  name,
  numbers: [],
  kind: "player",
  matchesPlayed: 0,
  seconds: 0,
  goals: 0,
  ...extra,
});

function stats(overrides: Record<string, unknown> = {}) {
  return {
    ok: true,
    value: {
      team: TEAM,
      rows: [row("Lucía", { matchesPlayed: 2, seconds: 2140, goals: 3 }), row("Marta")],
      sort: { column: "manual" },
      countedMatches: 2,
      skippedMatches: 0,
      ...overrides,
    },
  };
}

async function renderPage(search: Record<string, string | string[]> = {}) {
  const props = { params: Promise.resolve({ teamId: "t1" }), searchParams: Promise.resolve(search) } as PageProps<"/equipos/[teamId]/estadisticas">;
  return render(await SeasonStatsPage(props));
}

describe("season stats page", () => {
  beforeEach(() => {
    teamSeasonStatsFor.mockReset();
    cookieStore.get.mockReset();
    cookieStore.get.mockReturnValue(undefined);
    redirect.mockClear();
    notFound.mockClear();
  });

  it("shows the team, how many matches were counted and the table, in the manual order by default", async () => {
    teamSeasonStatsFor.mockResolvedValue(stats());

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Estadísticas" })).toBeInTheDocument();
    expect(screen.getByText("Benjamín A")).toBeInTheDocument();
    expect(screen.getByText("Partidos terminados: 2")).toBeInTheDocument();
    expect(teamSeasonStatsFor).toHaveBeenCalledWith({ teamId: "t1", sort: { column: "manual" } });
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((tableRow) => within(tableRow).getByRole("rowheader").textContent)).toEqual(["Lucía", "Marta"]);
    expect(screen.getByRole("link", { name: "Volver al equipo" })).toHaveAttribute("href", "/equipos/t1");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("asks for the order of the cookie, and lets ?orden= win over it", async () => {
    cookieStore.get.mockReturnValue({ name: "stats-sort", value: "goles-desc" });
    teamSeasonStatsFor.mockResolvedValue(stats({ sort: { column: "goals", direction: "desc" } }));

    const remembered = await renderPage();
    expect(teamSeasonStatsFor).toHaveBeenLastCalledWith({ teamId: "t1", sort: { column: "goals", direction: "desc" } });
    expect(screen.getByRole("columnheader", { name: "Goles" })).toHaveAttribute("aria-sort", "descending");
    remembered.unmount();

    teamSeasonStatsFor.mockResolvedValue(stats({ sort: { column: "minutes", direction: "desc" } }));
    await renderPage({ orden: "minutos" });
    expect(teamSeasonStatsFor).toHaveBeenLastCalledWith({ teamId: "t1", sort: { column: "minutes", direction: "desc" } });
    expect(screen.getByRole("columnheader", { name: "Minutos" })).toHaveAttribute("aria-sort", "descending");
  });

  it("falls back to the manual order for a made-up ?orden=, with no error", async () => {
    cookieStore.get.mockReturnValue({ name: "stats-sort", value: "goles-desc" });
    teamSeasonStatsFor.mockResolvedValue(stats());

    await renderPage({ orden: "banana" });

    expect(teamSeasonStatsFor).toHaveBeenCalledWith({ teamId: "t1", sort: { column: "manual" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("tells the coach how many matches could not be counted, in the singular and the plural", async () => {
    teamSeasonStatsFor.mockResolvedValue(stats({ skippedMatches: 1 }));
    const one = await renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("1 partido no se ha podido contar.");
    expect(screen.getByRole("table")).toBeInTheDocument();
    one.unmount();

    teamSeasonStatsFor.mockResolvedValue(stats({ skippedMatches: 3 }));
    await renderPage();
    expect(screen.getByRole("status")).toHaveTextContent("3 partidos no se han podido contar.");
  });

  it("shows only the empty message when no match was counted, with the way back", async () => {
    teamSeasonStatsFor.mockResolvedValue(stats({ countedMatches: 0, rows: [row("Marta")] }));

    await renderPage();

    expect(screen.getByText(/Todavía no hay partidos terminados/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "Volver al equipo" })).toHaveAttribute("href", "/equipos/t1");
  });

  it("answers 404 for a team the viewer cannot see and sends a visitor without session to login", async () => {
    teamSeasonStatsFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    teamSeasonStatsFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("shows a failure message when the stats cannot be loaded", async () => {
    teamSeasonStatsFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación. Inténtalo de nuevo.");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "Volver al equipo" })).toHaveAttribute("href", "/equipos/t1");
  });
});
