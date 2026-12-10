import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listAllTeams, redirect } = vi.hoisted(() => ({
  listAllTeams: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ listAllTeams, currentViewer: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect }));

import TeamsPage from "@/app/admin/equipos/page";

// The UI may not import domain values, so the formats are spelled out.
const format = (playersOnField: number, periodMinutes: number) => ({
  playersOnField,
  periods: 2,
  periodMinutes,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } },
});

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({}), searchParams: Promise.resolve(search) } as PageProps<"/admin/equipos">;
  return render(await TeamsPage(props));
}

describe("admin teams page", () => {
  beforeEach(() => {
    listAllTeams.mockReset();
    redirect.mockClear();
  });

  it("lists every team of the club with its format and a link to manage it", async () => {
    listAllTeams.mockResolvedValue({
      ok: true,
      value: [
        { id: "t1", name: "Alevín B", format: format(8, 30) },
        { id: "t2", name: "Benjamín A", format: format(7, 30) },
      ],
    });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Equipos" })).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole("link", { name: /Alevín B/ })).toHaveAttribute("href", "/admin/equipos/t1");
    expect(within(rows[0]!).getByText("Fútbol 8 · 2 × 30 min")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Fútbol 7 · 2 × 30 min")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nuevo equipo" })).toHaveAttribute("href", "/admin/equipos/nuevo");
  });

  it("shows an empty state when the club has no teams", async () => {
    listAllTeams.mockResolvedValue({ ok: true, value: [] });

    await renderPage();

    expect(screen.getByText("Todavía no hay equipos")).toBeInTheDocument();
  });

  it("shows a known error code and redirects a refused visitor", async () => {
    listAllTeams.mockResolvedValue({ ok: true, value: [] });
    await renderPage({ error: "no-disponible" });
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación.");

    listAllTeams.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });
});
