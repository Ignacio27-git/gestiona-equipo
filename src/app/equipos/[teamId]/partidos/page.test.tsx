import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { calendarFor, notFound, redirect } = vi.hoisted(() => ({
  calendarFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ calendarFor }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/equipos/[teamId]/partidos/actions", () => ({ restoreMatchAction: vi.fn() }));

import CalendarPage from "@/app/equipos/[teamId]/partidos/page";

const FORMAT = { playersOnField: 7, periods: 2, periodMinutes: 25, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };
const TEAM = {
  id: "t1",
  name: "Benjamín A",
  format: FORMAT,
  kits: [{ id: "k-home", name: "Home" }],
  archivedKits: [{ id: "k-old", name: "Retro" }],
};
const match = (id: string, opponent: string, extra: Record<string, unknown> = {}) => ({
  id,
  teamId: "t1",
  opponent,
  isHome: true,
  kitId: null,
  date: "2026-12-20",
  kickoffAt: null,
  round: null,
  competition: null,
  format: FORMAT,
  ...extra,
});

function calendar(view: Record<string, unknown> = {}) {
  return { ok: true, value: { team: TEAM, upcoming: [], played: [], archived: [], ...view } };
}

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ teamId: "t1" }), searchParams: Promise.resolve(search) } as PageProps<"/equipos/[teamId]/partidos">;
  return render(await CalendarPage(props));
}

describe("calendar page", () => {
  beforeEach(() => {
    calendarFor.mockReset();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("lists upcoming and played matches in their own sections, with a way to add one (S13.1)", async () => {
    calendarFor.mockResolvedValue(
      calendar({
        upcoming: [match("m1", "Betis", { kitId: "k-home" }), match("m2", "Sevilla")],
        played: [match("m3", "Cádiz", { date: "2026-11-01", kickoffAt: Date.parse("2026-11-01T11:00:00Z") })],
      }),
    );

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Partidos" })).toBeInTheDocument();
    expect(calendarFor).toHaveBeenCalledWith("t1");
    expect(screen.getByRole("heading", { level: 2, name: "Próximos" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Jugados" })).toBeInTheDocument();
    const upcoming = within(screen.getByRole("list", { name: "Partidos próximos" })).getAllByRole("listitem");
    expect(upcoming.map((row) => within(row).getByText(/^(Betis|Sevilla)$/).textContent)).toEqual(["Betis", "Sevilla"]);
    expect(within(upcoming[0]!).getByText("Home")).toBeInTheDocument();
    const played = within(screen.getByRole("list", { name: "Partidos jugados" })).getAllByRole("listitem");
    expect(within(played[0]!).getByText("Cádiz")).toBeInTheDocument();
    expect(within(played[0]!).getByText("dom, 1 nov · 12:00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Añadir partido" })).toHaveAttribute("href", "/equipos/t1/partidos/nuevo");
    expect(screen.getByRole("link", { name: "Volver al equipo" })).toHaveAttribute("href", "/equipos/t1");
  });

  it("shows Hora por confirmar for a match without time (S13.2)", async () => {
    calendarFor.mockResolvedValue(calendar({ upcoming: [match("m1", "Betis")] }));

    await renderPage();

    expect(screen.getByText("dom, 20 dic · Hora por confirmar")).toBeInTheDocument();
  });

  it("explains each empty section instead of showing an empty list", async () => {
    calendarFor.mockResolvedValue(calendar());

    await renderPage();

    expect(screen.getByText("No hay partidos próximos. Añade el primero.")).toBeInTheDocument();
    expect(screen.getByText("Todavía no hay partidos jugados.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Archivados" })).toBeNull();
  });

  it("lists archived matches apart so each can be restored, and resolves an archived kit by name", async () => {
    calendarFor.mockResolvedValue(calendar({ archived: [match("m9", "Granada", { kitId: "k-old" })] }));

    await renderPage();

    expect(screen.getByRole("heading", { level: 2, name: "Archivados" })).toBeInTheDocument();
    const archived = screen.getByRole("list", { name: "Partidos archivados" });
    expect(within(archived).getByText("Granada")).toBeInTheDocument();
    expect(within(archived).getByText("Retro")).toBeInTheDocument();
    expect(within(archived).getByRole("button", { name: "Recuperar partido contra Granada" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Partidos próximos" })).toBeNull();
  });

  it("shows the notices and only closed error codes", async () => {
    calendarFor.mockResolvedValue(calendar());

    const created = await renderPage({ aviso: "creado" });
    expect(screen.getByRole("status")).toHaveTextContent("Añadido correctamente.");
    created.unmount();

    const refused = await renderPage({ error: "no-encontrado" });
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha encontrado lo que buscas.");
    refused.unmount();

    await renderPage({ error: "<b>x</b>" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("answers 404 for a team the viewer cannot see and sends a visitor without session to login (S13.3)", async () => {
    calendarFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    calendarFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("shows a failure message when the calendar cannot be loaded", async () => {
    calendarFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación. Inténtalo de nuevo.");
  });
});
