// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({
  createTeamFromPreset: vi.fn(),
  assignCoachToTeam: vi.fn(),
  removeCoachFromTeam: vi.fn(),
}));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import { assignCoachAction, createTeamAction, removeCoachAction } from "@/app/admin/equipos/actions";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const USER = "11111111-1111-1111-1111-111111111111";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("team actions", () => {
  beforeEach(() => {
    Object.values(composition).forEach((fn) => fn.mockReset());
    redirect.mockClear();
  });

  it("creates a team from the chosen preset and opens it to assign coaches", async () => {
    composition.createTeamFromPreset.mockResolvedValue({ ok: true, value: { id: TEAM } });

    await expect(createTeamAction({ error: null }, form({ name: "Benjamín A", preset: "F7", kitName: "Home" }))).rejects.toThrow(
      `NEXT_REDIRECT:/admin/equipos/${TEAM}?aviso=creado`,
    );
    expect(composition.createTeamFromPreset).toHaveBeenCalledWith({ name: "Benjamín A", preset: "F7", kitName: "Home" });
  });

  it("keeps the typed name and the chosen preset when the team is refused", async () => {
    composition.createTeamFromPreset.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "name", code: "required" }] },
    });

    const state = await createTeamAction({ error: null }, form({ name: " ", preset: "F8", kitName: "" }));

    expect(state).toEqual({ error: "Escribe el nombre del equipo.", values: { name: " ", preset: "F8", kitName: "" } });
  });

  it("assigns and removes a coach, then shows the team again", async () => {
    composition.assignCoachToTeam.mockResolvedValue({ ok: true, value: undefined });
    composition.removeCoachFromTeam.mockResolvedValue({ ok: true, value: undefined });

    await expect(assignCoachAction(form({ teamId: TEAM, userId: USER }))).rejects.toThrow(`NEXT_REDIRECT:/admin/equipos/${TEAM}`);
    await expect(removeCoachAction(form({ teamId: TEAM, userId: USER }))).rejects.toThrow(`NEXT_REDIRECT:/admin/equipos/${TEAM}`);
    expect(composition.assignCoachToTeam).toHaveBeenCalledWith({ teamId: TEAM, userId: USER });
    expect(composition.removeCoachFromTeam).toHaveBeenCalledWith({ teamId: TEAM, userId: USER });
  });

  it("shows the team again with an error code when a coach cannot be assigned", async () => {
    composition.assignCoachToTeam.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    composition.removeCoachFromTeam.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await expect(assignCoachAction(form({ teamId: TEAM, userId: USER }))).rejects.toThrow(
      `NEXT_REDIRECT:/admin/equipos/${TEAM}?error=no-encontrado`,
    );
    await expect(removeCoachAction(form({ teamId: TEAM, userId: USER }))).rejects.toThrow(
      `NEXT_REDIRECT:/admin/equipos/${TEAM}?error=no-disponible`,
    );
  });

  it("falls back to the team list when the team id in the form is not a uuid", async () => {
    composition.assignCoachToTeam.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "teamId", code: "invalid" }] },
    });

    await expect(assignCoachAction(form({ teamId: "../x", userId: USER }))).rejects.toThrow(
      "NEXT_REDIRECT:/admin/equipos?error=no-disponible",
    );
  });
});
