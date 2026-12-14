import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { currentViewer, redirect } = vi.hoisted(() => ({
  currentViewer: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ currentViewer }));
vi.mock("next/navigation", () => ({ redirect, usePathname: () => "/admin/equipos" }));

import AdminLayout from "@/app/admin/layout";

describe("admin layout", () => {
  beforeEach(() => {
    currentViewer.mockReset();
    redirect.mockClear();
  });

  it("wraps the page of a club admin with the section navigation", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });

    render(await AdminLayout({ children: <p>contenido</p> } as LayoutProps<"/admin">));

    expect(screen.getByText("contenido")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Administración" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrenadores" })).toHaveAttribute("href", "/admin/entrenadores");
    expect(screen.getByRole("link", { name: "Equipos" })).toHaveAttribute("href", "/admin/equipos");
    expect(screen.getByRole("link", { name: "Mis equipos" })).toHaveAttribute("href", "/equipos");
    // usePathname is mocked as /admin/equipos: only that section is marked as current.
    expect(screen.getByRole("link", { name: "Equipos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Entrenadores" })).not.toHaveAttribute("aria-current");
  });

  it("renders nothing of the admin area for a coach or a visitor", async () => {
    currentViewer.mockResolvedValue({ userId: "c", isClubAdmin: false });
    await expect(AdminLayout({ children: <p>secreto</p> } as LayoutProps<"/admin">)).rejects.toThrow("NEXT_REDIRECT:/equipos");

    currentViewer.mockResolvedValue(null);
    await expect(AdminLayout({ children: <p>secreto</p> } as LayoutProps<"/admin">)).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });
});
