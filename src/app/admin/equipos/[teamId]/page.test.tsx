import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { teamAssignmentsFor, notFound, redirect } = vi.hoisted(() => ({
  teamAssignmentsFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ teamAssignmentsFor, currentViewer: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/admin/equipos/actions", () => ({ assignCoachAction: vi.fn(), removeCoachAction: vi.fn() }));

import TeamPage from "@/app/admin/equipos/[teamId]/page";

const TEAM = {
  id: "t1",
  name: "Benjamín A",
  format: {
    playersOnField: 7,
    periods: 2,
    periodMinutes: 30,
    substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } },
  },
};
const available = (userId: string, displayName: string) => ({
  userId,
  email: `${userId}@club.test`,
  displayName,
  active: true,
  isAdmin: false,
});

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ teamId: "t1" }), searchParams: Promise.resolve(search) } as PageProps<"/admin/equipos/[teamId]">;
  return render(await TeamPage(props));
}

describe("admin team detail page", () => {
  beforeEach(() => {
    teamAssignmentsFor.mockReset();
    redirect.mockClear();
  });

  it("lists the team's coaches with a remove button and the accounts that can still be added", async () => {
    teamAssignmentsFor.mockResolvedValue({
      ok: true,
      value: {
        team: TEAM,
        members: [{ userId: "u-ana", displayName: "Ana" }],
        available: [available("u-luis", "Luis"), available("u-zoe", "Zoe")],
      },
    });

    const { container } = await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Benjamín A" })).toBeInTheDocument();
    expect(screen.getByText("Fútbol 7 · 2 × 30 min")).toBeInTheDocument();
    const members = screen.getByRole("list", { name: "Entrenadores del equipo" });
    expect(within(members).getByText("Ana")).toBeInTheDocument();
    expect(within(members).getByRole("button", { name: "Quitar" })).toHaveAttribute("type", "submit");
    const candidates = screen.getByRole("list", { name: "Cuentas que se pueden añadir" });
    expect(within(candidates).getAllByRole("button", { name: "Añadir" })).toHaveLength(2);
    expect(within(candidates).getByText("Luis")).toBeInTheDocument();
    expect(container.querySelectorAll('input[name="teamId"]')).toHaveLength(3);
    expect(container.querySelector('input[name="userId"][value="u-ana"]')).not.toBeNull();
  });

  it("links to the team's hub, squad and format pages, even when the admin is not a member (S-SMU)", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: true, value: { team: TEAM, members: [], available: [] } });

    await renderPage();

    expect(screen.getByRole("link", { name: "Plantilla" })).toHaveAttribute("href", "/equipos/t1/plantilla");
    expect(screen.getByRole("link", { name: "Formato y reglas" })).toHaveAttribute("href", "/equipos/t1/formato");
    expect(screen.getByRole("link", { name: "Equipaciones" })).toHaveAttribute("href", "/equipos/t1");
  });

  it("shows empty states for a team without coaches and without anyone left to add", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: true, value: { team: TEAM, members: [], available: [] } });

    await renderPage();

    expect(screen.getByText("Este equipo todavía no tiene entrenadores.")).toBeInTheDocument();
    expect(screen.getByText("No hay más cuentas activas que añadir.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the creation notice and known errors", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: true, value: { team: TEAM, members: [], available: [] } });

    const created = await renderPage({ aviso: "creado" });
    expect(screen.getByRole("status")).toHaveTextContent("Creado correctamente.");
    created.unmount();

    await renderPage({ error: "no-encontrado" });
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha encontrado lo que buscas.");
  });

  it("answers 404 for an unknown team and redirects a refused visitor", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    teamAssignmentsFor.mockResolvedValue({ ok: false, error: { kind: "forbidden" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/equipos");
  });
});
