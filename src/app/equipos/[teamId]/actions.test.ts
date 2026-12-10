// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({
  saveTeamSettingsAs: vi.fn(),
  addKitToTeam: vi.fn(),
  renameKitOfTeam: vi.fn(),
  archiveKitOfTeam: vi.fn(),
  restoreKitOfTeam: vi.fn(),
}));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import {
  addKitAction,
  archiveKitAction,
  renameKitAction,
  restoreKitAction,
  saveFormatAction,
} from "@/app/equipos/[teamId]/actions";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const KIT = "b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const FORMAT_FORM = { teamId: TEAM, name: "Benjamín A", playersOnField: "7", periods: "2", periodMinutes: "30", limit: "limited", limitMax: "4", reentry: "on" };
const ok = { ok: true, value: undefined };

describe("team management actions", () => {
  beforeEach(() => {
    Object.values(composition).forEach((fn) => fn.mockReset());
    redirect.mockClear();
  });

  it("saves the format and shows the same page with a notice", async () => {
    composition.saveTeamSettingsAs.mockResolvedValue(ok);

    await expect(saveFormatAction(form(FORMAT_FORM))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}/formato?aviso=guardado`);
    expect(composition.saveTeamSettingsAs).toHaveBeenCalledWith({
      teamId: TEAM,
      name: "Benjamín A",
      format: {
        playersOnField: 7,
        periods: 2,
        periodMinutes: 30,
        substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 4 } },
      },
    });
  });

  it("answers a refused format with a closed error code on the same page", async () => {
    composition.saveTeamSettingsAs.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "periods", code: "out-of-range", min: 1, max: 4 }] },
    });
    await expect(saveFormatAction(form({ ...FORMAT_FORM, periods: "9" }))).rejects.toThrow(
      `NEXT_REDIRECT:/equipos/${TEAM}/formato?error=periodos-invalido`,
    );

    composition.saveTeamSettingsAs.mockResolvedValue({ ok: false, error: { kind: "forbidden" } });
    await expect(saveFormatAction(form(FORMAT_FORM))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}/formato?error=sin-permiso`);
  });

  it("sends a visitor without a session to login from any action", async () => {
    composition.addKitToTeam.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });

    await expect(addKitAction(form({ teamId: TEAM, name: "Away" }))).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("adds, renames, archives and restores a kit and then shows the team", async () => {
    composition.addKitToTeam.mockResolvedValue(ok);
    composition.renameKitOfTeam.mockResolvedValue(ok);
    composition.archiveKitOfTeam.mockResolvedValue(ok);
    composition.restoreKitOfTeam.mockResolvedValue(ok);

    await expect(addKitAction(form({ teamId: TEAM, name: "Away" }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}?aviso=creado`);
    await expect(renameKitAction(form({ teamId: TEAM, kitId: KIT, name: "Visitante" }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}?aviso=guardado`);
    await expect(archiveKitAction(form({ teamId: TEAM, kitId: KIT }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}?aviso=archivado`);
    await expect(restoreKitAction(form({ teamId: TEAM, kitId: KIT }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}?aviso=recuperado`);
    expect(composition.addKitToTeam).toHaveBeenCalledWith({ teamId: TEAM, name: "Away" });
    expect(composition.renameKitOfTeam).toHaveBeenCalledWith({ teamId: TEAM, kitId: KIT, name: "Visitante" });
    expect(composition.archiveKitOfTeam).toHaveBeenCalledWith({ teamId: TEAM, kitId: KIT });
    expect(composition.restoreKitOfTeam).toHaveBeenCalledWith({ teamId: TEAM, kitId: KIT });
  });

  it("shows the team again with a closed error code when a kit is refused", async () => {
    composition.addKitToTeam.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "kits.name", code: "duplicate", kitId: KIT }] },
    });
    composition.archiveKitOfTeam.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "kits", code: "out-of-range", min: 1 }] },
    });
    composition.restoreKitOfTeam.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "kits.name", code: "duplicate", kitId: KIT }] },
    });

    await expect(addKitAction(form({ teamId: TEAM, name: "home" }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}?error=equipacion-repetida`);
    await expect(archiveKitAction(form({ teamId: TEAM, kitId: KIT }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}?error=ultima-equipacion`);
    await expect(restoreKitAction(form({ teamId: TEAM, kitId: KIT }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}?error=equipacion-repetida`);
  });

  it("falls back to the team list when the team id in the form is not a uuid, without calling the use case", async () => {
    await expect(addKitAction(form({ teamId: "../admin", name: "Away" }))).rejects.toThrow("NEXT_REDIRECT:/equipos");
    await expect(saveFormatAction(form({ ...FORMAT_FORM, teamId: "x" }))).rejects.toThrow("NEXT_REDIRECT:/equipos");
    expect(composition.addKitToTeam).not.toHaveBeenCalled();
    expect(composition.saveTeamSettingsAs).not.toHaveBeenCalled();
  });
});
