import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listCoachAccounts, redirect } = vi.hoisted(() => ({
  listCoachAccounts: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ listCoachAccounts, currentViewer: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect }));

import CoachesPage from "@/app/admin/entrenadores/page";

const ACCOUNTS = [
  { userId: "u-ana", email: "ana@club.test", displayName: "Ana", active: true, isAdmin: false },
  { userId: "u-luis", email: "luis@club.test", displayName: "Luis", active: false, isAdmin: false },
  { userId: "u-boss", email: "boss@club.test", displayName: "Jefa", active: true, isAdmin: true },
];

async function renderPage(search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({}), searchParams: Promise.resolve(search) } as PageProps<"/admin/entrenadores">;
  return render(await CoachesPage(props));
}

describe("admin coaches page", () => {
  beforeEach(() => {
    listCoachAccounts.mockReset();
    redirect.mockClear();
  });

  it("lists every account with a link to its detail, flagging deactivated and admin accounts", async () => {
    listCoachAccounts.mockResolvedValue({ ok: true, value: ACCOUNTS });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Entrenadores" })).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByRole("link", { name: /Ana/ })).toHaveAttribute("href", "/admin/entrenadores/u-ana");
    expect(within(rows[0]!).queryByText("Desactivado")).toBeNull();
    expect(within(rows[1]!).getByText("Desactivado")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("luis@club.test")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("Administrador")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nuevo entrenador" })).toHaveAttribute("href", "/admin/entrenadores/nuevo");
  });

  it("shows an empty state when there are no accounts yet", async () => {
    listCoachAccounts.mockResolvedValue({ ok: true, value: [] });

    await renderPage();

    expect(screen.getByText("Todavía no hay entrenadores")).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("shows a notice from a known code and ignores an unknown one", async () => {
    listCoachAccounts.mockResolvedValue({ ok: true, value: ACCOUNTS });

    const known = await renderPage({ aviso: "creado" });
    expect(screen.getByRole("status")).toHaveTextContent("Creado correctamente.");
    known.unmount();

    await renderPage({ aviso: "<script>" });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sends a visitor the use case refuses away from the admin area", async () => {
    listCoachAccounts.mockResolvedValue({ ok: false, error: { kind: "forbidden" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/equipos");

    listCoachAccounts.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("explains an unavailable backend instead of crashing", async () => {
    listCoachAccounts.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación.");
  });
});
