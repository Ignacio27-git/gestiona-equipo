import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listCoachAccounts, notFound, redirect } = vi.hoisted(() => ({
  listCoachAccounts: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ listCoachAccounts, currentViewer: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("@/app/admin/entrenadores/actions", () => ({
  resetPasswordAction: vi.fn(),
  deactivateCoachAction: vi.fn(),
  reactivateCoachAction: vi.fn(),
}));

import CoachPage from "@/app/admin/entrenadores/[userId]/page";

const ACCOUNTS = [
  { userId: "u-ana", email: "ana@club.test", displayName: "Ana", active: true, isAdmin: false },
  { userId: "u-luis", email: "luis@club.test", displayName: "Luis", active: false, isAdmin: false },
  { userId: "u-boss", email: "boss@club.test", displayName: "Jefa", active: true, isAdmin: true },
];

async function renderPage(userId: string, search: Record<string, string> = {}) {
  const props = { params: Promise.resolve({ userId }), searchParams: Promise.resolve(search) } as PageProps<"/admin/entrenadores/[userId]">;
  return render(await CoachPage(props));
}

describe("admin coach detail page", () => {
  beforeEach(() => {
    listCoachAccounts.mockReset();
    listCoachAccounts.mockResolvedValue({ ok: true, value: ACCOUNTS });
  });

  it("offers a password reset and deactivation for an active coach", async () => {
    const { container } = await renderPage("u-ana");

    expect(screen.getByRole("heading", { level: 1, name: "Ana" })).toBeInTheDocument();
    expect(screen.getByText("ana@club.test")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cambiar contraseña" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desactivar cuenta" })).toHaveAttribute("type", "submit");
    expect(screen.queryByRole("button", { name: "Reactivar cuenta" })).toBeNull();
    expect(container.querySelectorAll('input[name="userId"]')).toHaveLength(2);
  });

  it("offers reactivation, not deactivation, for a deactivated coach and says so", async () => {
    await renderPage("u-luis");

    expect(screen.getByText("Desactivado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reactivar cuenta" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Desactivar cuenta" })).toBeNull();
  });

  it("offers nothing to change on an admin account", async () => {
    await renderPage("u-boss");

    expect(screen.getByText("Administrador")).toBeInTheDocument();
    expect(screen.getByText("Las cuentas de administrador no se pueden cambiar desde aquí.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a known error code as an alert and a known notice as a status", async () => {
    const withError = await renderPage("u-ana", { error: "propia" });
    expect(screen.getByRole("alert")).toHaveTextContent("No puedes desactivar tu propia cuenta.");
    withError.unmount();

    await renderPage("u-ana", { aviso: "desactivado" });
    expect(screen.getByRole("status")).toHaveTextContent("Cuenta desactivada. Ya no puede entrar.");
  });

  it("answers 404 for an unknown account", async () => {
    await expect(renderPage("u-nobody")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("redirects when the use case refuses the visitor", async () => {
    listCoachAccounts.mockResolvedValue({ ok: false, error: { kind: "forbidden" } });

    await expect(renderPage("u-ana")).rejects.toThrow("NEXT_REDIRECT:/equipos");
  });
});
