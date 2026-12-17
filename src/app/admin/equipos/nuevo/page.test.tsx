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
vi.mock("@/app/admin/equipos/actions", () => ({ createTeamAction: vi.fn() }));

import NewTeamPage from "@/app/admin/equipos/nuevo/page";

describe("new team page", () => {
  it("offers exactly the F7, F8 and F11 presets to a club admin", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });

    render(await NewTeamPage());

    expect(screen.getByRole("heading", { level: 1, name: "Nuevo equipo" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio").map((radio) => (radio as HTMLInputElement).value)).toEqual(["F7", "F8", "F11"]);
    expect(screen.getByLabelText("Fútbol 11 · 2 × 45 min")).toBeInTheDocument();
  });

  it("offers the RFAF onboarding next to the manual form, which stays as it was", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });

    render(await NewTeamPage());

    expect(screen.getByRole("link", { name: "Dar de alta desde la RFAF" })).toHaveAttribute("href", "/admin/equipos/nuevo/rfaf");
    expect(screen.getByRole("button", { name: "Crear equipo" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", "/admin/equipos");
  });

  it("does not render the form for a coach", async () => {
    currentViewer.mockResolvedValue({ userId: "c", isClubAdmin: false });

    await expect(NewTeamPage()).rejects.toThrow("NEXT_REDIRECT:/equipos");
  });
});
