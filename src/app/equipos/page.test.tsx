import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { myTeams, redirect } = vi.hoisted(() => ({
  myTeams: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ myTeams }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/app/entrar/actions", () => ({ logoutAction: vi.fn() }));

import MyTeamsPage from "@/app/equipos/page";
import type { TeamSummary } from "@/application/access/team-summary";

// The UI may not import domain values, so the fixtures spell the formats out.
const F7: TeamSummary["format"] = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 30,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

describe("my teams page", () => {
  beforeEach(() => {
    myTeams.mockReset();
    redirect.mockClear();
  });

  it("lists the teams of the signed-in user and offers to sign out", async () => {
    myTeams.mockResolvedValue({ ok: true, value: { teams: [{ id: "t1", name: "Benjamín A", format: F7 }], isClubAdmin: false } });

    render(await MyTeamsPage());

    expect(screen.getByRole("heading", { level: 1, name: "Mis equipos" })).toBeInTheDocument();
    expect(screen.getByText("Benjamín A")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salir" })).toHaveAttribute("type", "submit");
  });

  it("shows the empty state when the user has no teams (S-CA-13)", async () => {
    myTeams.mockResolvedValue({ ok: true, value: { teams: [], isClubAdmin: false } });

    render(await MyTeamsPage());

    expect(screen.getByText("Todavía no tienes equipos")).toBeInTheDocument();
  });

  it("sends an unauthenticated request to login instead of rendering", async () => {
    myTeams.mockResolvedValue({ ok: false, error: "unauthenticated" });

    await expect(MyTeamsPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("shows the admin entry link to the club admin (S8)", async () => {
    myTeams.mockResolvedValue({ ok: true, value: { teams: [], isClubAdmin: true } });

    render(await MyTeamsPage());

    expect(screen.getByRole("link", { name: "Administración" })).toHaveAttribute("href", "/admin/equipos");
  });

  it("groups the admin entry link with «Salir», away from the team list", async () => {
    myTeams.mockResolvedValue({ ok: true, value: { teams: [], isClubAdmin: true } });

    render(await MyTeamsPage());

    const link = screen.getByRole("link", { name: "Administración" });
    const group = link.closest("[data-account-actions]");
    expect(group).not.toBeNull();
    expect(group).toContainElement(screen.getByRole("button", { name: "Salir" }));
  });

  it("does not render the admin entry link for a coach who is not admin (S9)", async () => {
    myTeams.mockResolvedValue({
      ok: true,
      value: { teams: [{ id: "t1", name: "Benjamín A", format: F7 }], isClubAdmin: false },
    });

    render(await MyTeamsPage());

    expect(screen.getByText("Benjamín A")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Administración" })).toBeNull();
  });

  it("shows both the teams and the admin entry link to an admin who also coaches (S10)", async () => {
    myTeams.mockResolvedValue({
      ok: true,
      value: { teams: [{ id: "t1", name: "Benjamín A", format: F7 }], isClubAdmin: true },
    });

    render(await MyTeamsPage());

    expect(screen.getByText("Benjamín A")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Administración" })).toHaveAttribute("href", "/admin/equipos");
  });
});
