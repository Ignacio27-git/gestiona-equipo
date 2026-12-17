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
vi.mock("@/app/admin/equipos/nuevo/rfaf/actions", () => ({ previewRfafTeamAction: vi.fn(), createRfafTeamAction: vi.fn() }));

import RfafNewTeamPage, { maxDuration } from "@/app/admin/equipos/nuevo/rfaf/page";

describe("RFAF onboarding page", () => {
  it("shows the link form to a club admin, with a way back to manual entry", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });

    render(await RfafNewTeamPage());

    expect(screen.getByRole("heading", { level: 1, name: "Nuevo equipo desde la RFAF" })).toBeInTheDocument();
    expect(screen.getByLabelText("Enlace del equipo")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", "/admin/equipos/nuevo");
  });

  it("redirects a coach as every other admin page does (S-RTO-1)", async () => {
    currentViewer.mockResolvedValue({ userId: "c", isClubAdmin: false });

    await expect(RfafNewTeamPage()).rejects.toThrow("NEXT_REDIRECT:/equipos");
  });

  it("declares a duration above the 45 s import deadline and within the plan limit (RTO-7)", () => {
    expect(maxDuration).toBe(60);
  });
});
