import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  familyLinkStatusFor: vi.fn(),
  teamDetailsFor: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ familyLinkStatusFor: mocks.familyLinkStatusFor, teamDetailsFor: mocks.teamDetailsFor }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect, notFound: mocks.notFound }));
vi.mock("@/app/equipos/[teamId]/familias/actions", () => ({ familyLinkAction: vi.fn() }));

import FamilyLinkPage from "@/app/equipos/[teamId]/familias/page";

const TEAM_ID = "11111111-1111-4111-8111-111111111111";
const TEAM = { id: TEAM_ID, name: "Benjamín A" };

async function renderPage(teamId = TEAM_ID) {
  const props = { params: Promise.resolve({ teamId }) } as PageProps<"/equipos/[teamId]/familias">;
  return render(await FamilyLinkPage(props));
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockClear();
  mocks.teamDetailsFor.mockResolvedValue({ ok: true, value: TEAM });
});

describe("family link page", () => {
  it("offers to create a link when the team has none", async () => {
    mocks.familyLinkStatusFor.mockResolvedValue({ ok: true, value: { active: false } });

    await renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Enlace para familias" })).toBeInTheDocument();
    expect(screen.getByText("Benjamín A")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear enlace" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", `/equipos/${TEAM_ID}`);
    expect(mocks.familyLinkStatusFor).toHaveBeenCalledWith(TEAM_ID);
  });

  it("shows the dates of an active link, in Madrid time, and never a link", async () => {
    mocks.familyLinkStatusFor.mockResolvedValue({
      ok: true,
      value: { active: true, createdAt: Date.parse("2026-12-21T10:00:00Z"), rotatedAt: Date.parse("2027-01-03T09:00:00Z") },
    });

    const { container } = await renderPage();

    expect(screen.getByText("Enlace activo")).toBeInTheDocument();
    expect(screen.getByText(/Creado el 21 dic 2026 · Regenerado el 3 ene 2027/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regenerar" })).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("/familias/");
  });

  it("is a 404 for a malformed id, before reading anything", async () => {
    await expect(renderPage("nope")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.familyLinkStatusFor).not.toHaveBeenCalled();
  });

  it("sends a visitor without a session to the login page", async () => {
    mocks.familyLinkStatusFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    mocks.teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });

    await expect(renderPage()).rejects.toThrow(/NEXT_REDIRECT:\/entrar/);
  });

  it("is a 404 for a team the viewer cannot see", async () => {
    mocks.familyLinkStatusFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    mocks.teamDetailsFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });

    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("explains an outage instead of showing the panel", async () => {
    mocks.familyLinkStatusFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación");
    expect(screen.queryByRole("button", { name: "Crear enlace" })).toBeNull();
  });
});
