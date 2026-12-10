// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({
  savePlayerToSquad: vi.fn(),
  archivePlayerOfSquad: vi.fn(),
  restorePlayerOfSquad: vi.fn(),
  movePlayerInSquad: vi.fn(),
}));
const cookieStore = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn() }));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));

import {
  archivePlayerAction,
  movePlayerAction,
  restorePlayerAction,
  savePlayerAction,
  setSortAction,
} from "@/app/equipos/[teamId]/plantilla/actions";
import { SORT_COOKIE } from "@/app/equipos/[teamId]/plantilla/_lib/sort-preference";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const PLAYER = "c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3";
const KIT_HOME = "b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2";
const KIT_AWAY = "d4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4";
const SQUAD = `/equipos/${TEAM}/plantilla`;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const ok = { ok: true, value: undefined };
const saved = (clashes: unknown[] = []) => ({ ok: true, value: { player: { id: PLAYER }, clashes } });

describe("squad actions", () => {
  beforeEach(() => {
    Object.values(composition).forEach((fn) => fn.mockReset());
    cookieStore.set.mockReset();
    redirect.mockClear();
  });

  describe("setSortAction", () => {
    it("remembers the order on this device and shows the squad", async () => {
      await expect(setSortAction(form({ teamId: TEAM, orden: "posicion" }))).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}`);

      expect(cookieStore.set).toHaveBeenCalledWith(
        SORT_COOKIE,
        "posicion",
        expect.objectContaining({ path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 }),
      );
    });

    it("keeps the kit the numbers are read from", async () => {
      await expect(setSortAction(form({ teamId: TEAM, orden: "dorsal", equipacion: KIT_AWAY }))).rejects.toThrow(
        `NEXT_REDIRECT:${SQUAD}?equipacion=${KIT_AWAY}`,
      );
      expect(cookieStore.set).toHaveBeenCalledWith(SORT_COOKIE, "dorsal", expect.any(Object));
    });

    it("stores nothing for a made-up order, and drops a kit that is not a uuid", async () => {
      await expect(setSortAction(form({ teamId: TEAM, orden: "../x", equipacion: "k" }))).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}`);
      expect(cookieStore.set).not.toHaveBeenCalled();
    });

    it("falls back to the team list when the team id is not a uuid", async () => {
      await expect(setSortAction(form({ teamId: "../admin", orden: "manual" }))).rejects.toThrow("NEXT_REDIRECT:/equipos");
      expect(cookieStore.set).not.toHaveBeenCalled();
    });
  });

  describe("savePlayerAction", () => {
    it("creates a player with the position and one number per kit, then shows the squad", async () => {
      composition.savePlayerToSquad.mockResolvedValue(saved());

      await expect(
        savePlayerAction(form({ teamId: TEAM, name: "Lucía", position: "MID", [`number-${KIT_HOME}`]: "7", [`number-${KIT_AWAY}`]: "" })),
      ).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}?aviso=creado`);

      expect(composition.savePlayerToSquad).toHaveBeenCalledWith({
        teamId: TEAM,
        playerId: undefined,
        name: "Lucía",
        position: "MID",
        numbers: { [KIT_HOME]: "7", [KIT_AWAY]: "" },
      });
    });

    it("edits an existing player and says so", async () => {
      composition.savePlayerToSquad.mockResolvedValue(saved());

      await expect(
        savePlayerAction(form({ teamId: TEAM, playerId: PLAYER, name: "Lucía R.", position: "", [`number-${KIT_HOME}`]: "9" })),
      ).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}?aviso=guardado`);
      expect(composition.savePlayerToSquad).toHaveBeenCalledWith({
        teamId: TEAM,
        playerId: PLAYER,
        name: "Lucía R.",
        position: "",
        numbers: { [KIT_HOME]: "9" },
      });
    });

    it("saves anyway and warns when another player wears the same number (non-blocking, D-32)", async () => {
      composition.savePlayerToSquad.mockResolvedValue(saved([{ kitId: KIT_HOME, number: 9, withPlayers: ["Marta"] }]));

      await expect(
        savePlayerAction(form({ teamId: TEAM, name: "Lucía", position: "", [`number-${KIT_HOME}`]: "9" })),
      ).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}?aviso=dorsal-repetido`);
      expect(composition.savePlayerToSquad).toHaveBeenCalledTimes(1);
    });

    it("sends a refused player back to the form with a closed error code", async () => {
      composition.savePlayerToSquad.mockResolvedValue({
        ok: false,
        error: { kind: "invalid", issues: [{ field: "name", code: "required" }] },
      });
      await expect(savePlayerAction(form({ teamId: TEAM, name: "", position: "" }))).rejects.toThrow(
        `NEXT_REDIRECT:${SQUAD}/nuevo?error=jugador-nombre-obligatorio`,
      );

      composition.savePlayerToSquad.mockResolvedValue({
        ok: false,
        error: { kind: "invalid", issues: [{ field: "shirtNumber", code: "out-of-range", kitId: KIT_HOME, min: 1, max: 99 }] },
      });
      await expect(
        savePlayerAction(form({ teamId: TEAM, playerId: PLAYER, name: "Lucía", position: "", [`number-${KIT_HOME}`]: "100" })),
      ).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}/${PLAYER}?error=dorsal-invalido`);
    });

    it("sends a visitor without a session to login", async () => {
      composition.savePlayerToSquad.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
      await expect(savePlayerAction(form({ teamId: TEAM, name: "Lucía" }))).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
    });
  });

  describe("archive, restore and move", () => {
    it("archives a player and shows the squad", async () => {
      composition.archivePlayerOfSquad.mockResolvedValue(ok);
      await expect(archivePlayerAction(form({ teamId: TEAM, playerId: PLAYER }))).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}?aviso=archivado`);
      expect(composition.archivePlayerOfSquad).toHaveBeenCalledWith({ teamId: TEAM, playerId: PLAYER });
    });

    it("restores a player: the notice is recuperado, a refusal is a closed code", async () => {
      composition.restorePlayerOfSquad.mockResolvedValue(ok);
      await expect(restorePlayerAction(form({ teamId: TEAM, playerId: PLAYER }))).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}?aviso=recuperado`);

      composition.restorePlayerOfSquad.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
      await expect(restorePlayerAction(form({ teamId: TEAM, playerId: PLAYER }))).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}?error=no-encontrado`);
    });

    it("moves a player up or down and shows the squad without a notice", async () => {
      composition.movePlayerInSquad.mockResolvedValue(ok);
      await expect(movePlayerAction(form({ teamId: TEAM, playerId: PLAYER, direction: "up" }))).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}`);
      expect(composition.movePlayerInSquad).toHaveBeenCalledWith({ teamId: TEAM, playerId: PLAYER, direction: "up" });

      await expect(movePlayerAction(form({ teamId: TEAM, playerId: PLAYER, direction: "down" }))).rejects.toThrow(`NEXT_REDIRECT:${SQUAD}`);
      expect(composition.movePlayerInSquad).toHaveBeenLastCalledWith({ teamId: TEAM, playerId: PLAYER, direction: "down" });
    });

    it("falls back to the team list for a malformed team id, without touching the squad", async () => {
      await expect(archivePlayerAction(form({ teamId: "x", playerId: PLAYER }))).rejects.toThrow("NEXT_REDIRECT:/equipos");
      expect(composition.archivePlayerOfSquad).not.toHaveBeenCalled();
    });
  });
});
