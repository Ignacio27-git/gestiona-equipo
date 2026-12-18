import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { teamAssignmentsFor, rfafSourceStatus, notFound, redirect } = vi.hoisted(() => ({
  teamAssignmentsFor: vi.fn(),
  rfafSourceStatus: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ teamAssignmentsFor, rfafSourceStatus, currentViewer: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/admin/equipos/actions", () => ({ assignCoachAction: vi.fn(), removeCoachAction: vi.fn() }));
vi.mock("@/app/admin/equipos/[teamId]/actions", () => ({ importRfafTeamAction: vi.fn(), refreshRfafTeamAction: vi.fn() }));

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
    rfafSourceStatus.mockReset();
    rfafSourceStatus.mockResolvedValue({ ok: true, value: { hasSource: true } });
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
    // One per coach form (remove, add, add) plus the RFAF import form.
    expect(container.querySelectorAll('input[name="teamId"]')).toHaveLength(4);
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
    // Without coaches and candidates the only button left is the RFAF refresh.
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Actualizar desde la RFAF"]);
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

  it("shows only the refresh for a team with a stored RFAF source: no one-click import and no link fields (RR-17 S1)", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: true, value: { team: TEAM, members: [], available: [] } });

    const { container } = await renderPage();

    expect(screen.getByRole("heading", { level: 2, name: "Actualizar desde la RFAF" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Importar desde la RFAF" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 2, name: "Importar desde la RFAF" })).toBeNull();
    expect(screen.queryByLabelText("Enlace del calendario")).toBeNull();
    expect(container.querySelector('input[name="teamId"][value="t1"]')).not.toBeNull();
    expect(container.querySelector('input[name="step"][value="preview"]')).not.toBeNull();
    expect(rfafSourceStatus).toHaveBeenCalledWith("t1");
  });

  it("loads the page with the source status only: the mocked composition has no refresh or state reader to call (RR-17)", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: true, value: { team: TEAM, members: [], available: [] } });

    await renderPage();

    expect(rfafSourceStatus).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toBeInTheDocument();
  });

  it("asks a team without a stored source for both links and offers the one-click import, with no refresh (RR-17 S2, RI-13 S1, RO-1)", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: true, value: { team: TEAM, members: [], available: [] } });
    rfafSourceStatus.mockResolvedValue({ ok: true, value: { hasSource: false } });

    await renderPage();

    expect(screen.getByLabelText("Enlace del calendario")).toBeInTheDocument();
    expect(screen.getByLabelText("Enlace del equipo")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Importar desde la RFAF" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Importar desde la RFAF" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Actualizar desde la RFAF" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 2, name: "Actualizar desde la RFAF" })).toBeNull();
  });

  it("hides the import and shows the error when the source status cannot be read; a refused visitor never gets it (RI-1)", async () => {
    teamAssignmentsFor.mockResolvedValue({ ok: true, value: { team: TEAM, members: [], available: [] } });
    rfafSourceStatus.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.queryByRole("button", { name: "Importar desde la RFAF" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Actualizar desde la RFAF" })).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación. Inténtalo de nuevo.");

    teamAssignmentsFor.mockResolvedValue({ ok: false, error: { kind: "forbidden" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/equipos");
    expect(rfafSourceStatus).toHaveBeenCalledTimes(1);
  });
});
