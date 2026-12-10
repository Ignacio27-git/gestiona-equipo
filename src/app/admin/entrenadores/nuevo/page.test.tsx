import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { currentViewer, redirect } = vi.hoisted(() => ({
  currentViewer: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ currentViewer }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/app/admin/entrenadores/actions", () => ({ createCoachAction: vi.fn() }));

import NewCoachPage from "@/app/admin/entrenadores/nuevo/page";

describe("new coach page", () => {
  it("shows the form to a club admin", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });

    render(await NewCoachPage());

    expect(screen.getByRole("heading", { level: 1, name: "Nuevo entrenador" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear entrenador" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", "/admin/entrenadores");
  });

  it("does not render the form for a coach, even when the layout was skipped", async () => {
    currentViewer.mockResolvedValue({ userId: "c", isClubAdmin: false });

    await expect(NewCoachPage()).rejects.toThrow("NEXT_REDIRECT:/equipos");
  });
});
