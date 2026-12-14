import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listTeamSquad, listTeamArchivedPlayers, notFound, redirect, cookieStore } = vi.hoisted(() => ({
  listTeamSquad: vi.fn(),
  listTeamArchivedPlayers: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
  cookieStore: { get: vi.fn() },
}));
vi.mock("@/composition", () => ({ listTeamSquad, listTeamArchivedPlayers }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("@/app/equipos/[teamId]/plantilla/actions", () => ({
  setSortAction: vi.fn(),
  movePlayerAction: vi.fn(),
  restorePlayerAction: vi.fn(),
}));
vi.mock("@/app/equipos/[teamId]/actions", () => ({
  addKitAction: vi.fn(),
  renameKitAction: vi.fn(),
  archiveKitAction: vi.fn(),
  restoreKitAction: vi.fn(),
}));

import SquadPage from "@/app/equipos/[teamId]/plantilla/page";

const FORMAT = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 30,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } },
};
const HOME = { id: "k-home", name: "Home" };
const AWAY = { id: "k-away", name: "Away" };
const TEAM = { id: "t1", name: "Benjamín A", format: FORMAT, kits: [HOME, AWAY], archivedKits: [] };
const player = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  teamId: "t1",
  name,
  shirtNumbers: {},
  ...extra,
});
const LUCIA = player("p1", "Lucía", { position: "MID", shirtNumbers: { "k-home": 7, "k-away": 11 } });
const MARTA = player("p2", "Marta", { position: "GK", shirtNumbers: { "k-home": 1 } });
const ELENA = player("p3", "Elena");

function squad(players: unknown[], overrides: Record<string, unknown> = {}) {
  return { ok: true, value: { team: TEAM, players, sort: "manual", kitId: "k-home", ...overrides } };
}

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ teamId: "t1" }), searchParams: Promise.resolve(search) } as PageProps<"/equipos/[teamId]/plantilla">;
  return render(await SquadPage(props));
}

describe("squad page", () => {
  beforeEach(() => {
    listTeamSquad.mockReset();
    listTeamArchivedPlayers.mockReset();
    cookieStore.get.mockReset();
    cookieStore.get.mockReturnValue(undefined);
    listTeamArchivedPlayers.mockResolvedValue({ ok: true, value: [] });
    redirect.mockClear();
    notFound.mockClear();
  });

  it("lists the squad in the manual order by default, with name, position and number (S-SMU-1)", async () => {
    listTeamSquad.mockResolvedValue(squad([LUCIA, MARTA, ELENA]));

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Plantilla" })).toBeInTheDocument();
    expect(listTeamSquad).toHaveBeenCalledWith({ teamId: "t1", sort: "manual", kitId: undefined });
    const rows = within(screen.getByRole("list", { name: "Jugadores" })).getAllByRole("listitem");
    expect(rows.map((row) => within(row).getByText(/^(Lucía|Marta|Elena)$/).textContent)).toEqual(["Lucía", "Marta", "Elena"]);
    expect(within(rows[0]!).getByText("MED")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("7")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("PT")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("Sin dorsal")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Añadir jugador" })).toHaveAttribute("href", "/equipos/t1/plantilla/nuevo");
  });

  it("reorders only in the manual order: Subir and Bajar there, not in a sorted view", async () => {
    listTeamSquad.mockResolvedValue(squad([LUCIA, MARTA]));
    const manual = await renderPage();
    expect(screen.getByRole("button", { name: "Subir a Lucía" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar a Lucía" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Subir a Marta" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bajar a Marta" })).toBeDisabled();
    manual.unmount();

    listTeamSquad.mockResolvedValue(squad([MARTA, LUCIA], { sort: "position" }));
    await renderPage({ orden: "posicion" });
    expect(screen.queryByRole("button", { name: /Subir|Bajar/ })).toBeNull();
    expect(screen.getByText("Para reordenar a mano, elige el orden Manual.")).toBeInTheDocument();
  });

  it("remembers the order of this device: the cookie is used, and the URL wins over it (3.1)", async () => {
    cookieStore.get.mockReturnValue({ name: "squad-sort", value: "posicion-desc" });
    listTeamSquad.mockResolvedValue(squad([LUCIA], { sort: "position-desc" }));
    const remembered = await renderPage();
    expect(listTeamSquad).toHaveBeenLastCalledWith({ teamId: "t1", sort: "position-desc", kitId: undefined });
    expect(screen.getByRole("button", { name: "Delantero primero" })).toHaveAttribute("aria-pressed", "true");
    remembered.unmount();

    listTeamSquad.mockResolvedValue(squad([LUCIA], { sort: "number", kitId: "k-away" }));
    await renderPage({ orden: "dorsal", equipacion: "k-away" });
    expect(listTeamSquad).toHaveBeenLastCalledWith({ teamId: "t1", sort: "number", kitId: "k-away" });
  });

  it("shows the number of the chosen kit and warns of a repeated one", async () => {
    const twin = player("p4", "Carla", { position: "DEF", shirtNumbers: { "k-home": 7 } });
    listTeamSquad.mockResolvedValue(squad([LUCIA, twin, MARTA]));
    const home = await renderPage();
    const rows = within(screen.getByRole("list", { name: "Jugadores" })).getAllByRole("listitem");
    expect(within(rows[0]!).getByText("Dorsal repetido")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Dorsal repetido")).toBeInTheDocument();
    expect(within(rows[2]!).queryByText("Dorsal repetido")).toBeNull();
    home.unmount();

    listTeamSquad.mockResolvedValue(squad([LUCIA, twin, MARTA], { kitId: "k-away" }));
    await renderPage({ equipacion: "k-away" });
    const away = within(screen.getByRole("list", { name: "Jugadores" })).getAllByRole("listitem");
    expect(within(away[0]!).getByText("11")).toBeInTheDocument();
    expect(screen.queryByText("Dorsal repetido")).toBeNull();
  });

  it("invites to add the first player when the squad is empty", async () => {
    listTeamSquad.mockResolvedValue(squad([]));

    await renderPage();

    expect(screen.getByText("Todavía no hay jugadores. Añade el primero.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Jugadores" })).toBeNull();
  });

  it("asks a legacy team without kits to add the first one (S-SMU-8)", async () => {
    listTeamSquad.mockResolvedValue(squad([], { team: { ...TEAM, kits: [] }, kitId: undefined }));

    await renderPage();

    expect(screen.getByRole("heading", { name: "Este equipo todavía no tiene equipaciones" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Añadir equipación" })).toHaveAttribute("href", "/equipos/t1#equipaciones");
  });

  it("lists archived players apart so each can be restored (3.5, S-SMU-5)", async () => {
    listTeamSquad.mockResolvedValue(squad([LUCIA]));
    listTeamArchivedPlayers.mockResolvedValue({ ok: true, value: [player("p9", "Paula")] });

    await renderPage();

    const archived = screen.getByRole("list", { name: "Jugadores archivados" });
    expect(screen.getByRole("heading", { level: 2, name: "Archivados" })).toBeInTheDocument();
    expect(within(archived).getByText("Paula")).toBeInTheDocument();
    expect(within(archived).getByRole("button", { name: "Recuperar a Paula" })).toHaveAttribute("type", "submit");
    expect(within(archived).getByRole("button", { name: "Recuperar a Paula" })).toHaveClass("px-3");
    expect(within(screen.getByRole("list", { name: "Jugadores" })).queryByText("Paula")).toBeNull();
  });

  it("has no Archivados section when nobody is archived", async () => {
    listTeamSquad.mockResolvedValue(squad([LUCIA]));

    await renderPage();

    expect(screen.queryByRole("heading", { name: "Archivados" })).toBeNull();
  });

  it("shows the notices, including the non-blocking number warning, and only closed error codes", async () => {
    listTeamSquad.mockResolvedValue(squad([LUCIA]));

    const warned = await renderPage({ aviso: "dorsal-repetido" });
    expect(screen.getByRole("status")).toHaveTextContent("Otro jugador ya lleva ese dorsal");
    warned.unmount();

    const restored = await renderPage({ aviso: "recuperado" });
    expect(screen.getByRole("status")).toHaveTextContent("Recuperado correctamente.");
    restored.unmount();

    const refused = await renderPage({ error: "equipacion-repetida" });
    expect(screen.getByRole("alert")).toHaveTextContent("Ya hay una equipación activa con ese nombre.");
    refused.unmount();

    await renderPage({ error: "<b>x</b>" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("answers 404 for a team the viewer cannot see and sends a visitor without session to login", async () => {
    listTeamSquad.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    listTeamSquad.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("shows a failure message when the squad cannot be loaded", async () => {
    listTeamSquad.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación. Inténtalo de nuevo.");
  });
});
