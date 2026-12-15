// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({
  saveMatchAs: vi.fn(),
  archiveMatchOf: vi.fn(),
  restoreMatchOf: vi.fn(),
}));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import { archiveMatchAction, restoreMatchAction, saveMatchAction } from "@/app/equipos/[teamId]/partidos/actions";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const MATCH = "c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3";
const CALENDAR = `/equipos/${TEAM}/partidos`;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const FIELDS = {
  teamId: TEAM,
  opponent: "Betis",
  venue: "home",
  date: "2026-12-20",
  time: "16:00",
  kitId: "",
  round: "3",
  competition: "Liga",
  playersOnField: "7",
  periods: "2",
  periodMinutes: "25",
};
const saved = { ok: true, value: { id: MATCH } };
const refused = (issue: { field: string; code: string }) => ({ ok: false, error: { kind: "invalid", issues: [issue] } });

describe("match actions", () => {
  beforeEach(() => {
    Object.values(composition).forEach((fn) => fn.mockReset());
    redirect.mockClear();
  });

  describe("saveMatchAction", () => {
    it("creates a match from the form and shows the calendar with a notice", async () => {
      composition.saveMatchAs.mockResolvedValue(saved);

      await expect(saveMatchAction(form(FIELDS))).rejects.toThrow(`NEXT_REDIRECT:${CALENDAR}?aviso=creado`);

      expect(composition.saveMatchAs).toHaveBeenCalledWith({
        teamId: TEAM,
        matchId: undefined,
        opponent: "Betis",
        isHome: true,
        date: "2026-12-20",
        time: "16:00",
        kitId: null,
        round: 3,
        competition: "Liga",
        format: { periods: 2, periodMinutes: 25 },
      });
    });

    it("passes only periods and minutes as the format, even if players on the field is sent", async () => {
      composition.saveMatchAs.mockResolvedValue(saved);

      await expect(saveMatchAction(form({ ...FIELDS, playersOnField: "11" }))).rejects.toThrow(`NEXT_REDIRECT:${CALENDAR}?aviso=creado`);

      expect(composition.saveMatchAs).toHaveBeenCalledWith(expect.objectContaining({ format: { periods: 2, periodMinutes: 25 } }));
    });

    it("edits when the form carries a match id and says it was saved", async () => {
      composition.saveMatchAs.mockResolvedValue(saved);

      await expect(saveMatchAction(form({ ...FIELDS, matchId: MATCH, venue: "away" }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}?aviso=guardado`,
      );

      expect(composition.saveMatchAs).toHaveBeenCalledWith(expect.objectContaining({ matchId: MATCH, isHome: false }));
    });

    it("returns to the new-match form with one closed error code after a refusal", async () => {
      composition.saveMatchAs.mockResolvedValue(refused({ field: "opponent", code: "required" }));
      await expect(saveMatchAction(form({ ...FIELDS, opponent: "" }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}/nuevo?error=rival-obligatorio`,
      );

      composition.saveMatchAs.mockResolvedValue(refused({ field: "time", code: "nonexistent-time" }));
      await expect(saveMatchAction(form(FIELDS))).rejects.toThrow(`NEXT_REDIRECT:${CALENDAR}/nuevo?error=hora-inexistente`);
    });

    it("returns to the edit form of that match after a refusal", async () => {
      composition.saveMatchAs.mockResolvedValue(refused({ field: "round", code: "out-of-range" }));

      await expect(saveMatchAction(form({ ...FIELDS, matchId: MATCH }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}/${MATCH}?error=jornada-invalida`,
      );
    });

    it("sends an expired session to login and a missing match back to the calendar", async () => {
      composition.saveMatchAs.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
      await expect(saveMatchAction(form(FIELDS))).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");

      composition.saveMatchAs.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
      await expect(saveMatchAction(form({ ...FIELDS, matchId: MATCH }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}/${MATCH}?error=no-encontrado`,
      );
    });

    it("never puts a malformed id in a URL: a bad team goes to the team list, a bad match to the calendar", async () => {
      await expect(saveMatchAction(form({ ...FIELDS, teamId: "../x" }))).rejects.toThrow("NEXT_REDIRECT:/equipos");
      await expect(saveMatchAction(form({ ...FIELDS, matchId: "<b>" }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}?error=no-encontrado`,
      );
      expect(composition.saveMatchAs).not.toHaveBeenCalled();
    });
  });

  describe("archiveMatchAction and restoreMatchAction", () => {
    it("archives and shows the calendar with the archived notice", async () => {
      composition.archiveMatchOf.mockResolvedValue({ ok: true, value: undefined });

      await expect(archiveMatchAction(form({ teamId: TEAM, matchId: MATCH }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}?aviso=archivado`,
      );
      expect(composition.archiveMatchOf).toHaveBeenCalledWith({ teamId: TEAM, matchId: MATCH });
    });

    it("restores and shows the calendar with the restored notice", async () => {
      composition.restoreMatchOf.mockResolvedValue({ ok: true, value: undefined });

      await expect(restoreMatchAction(form({ teamId: TEAM, matchId: MATCH }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}?aviso=recuperado`,
      );
      expect(composition.restoreMatchOf).toHaveBeenCalledWith({ teamId: TEAM, matchId: MATCH });
    });

    it("answers a refusal with a closed code on the calendar", async () => {
      composition.archiveMatchOf.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
      await expect(archiveMatchAction(form({ teamId: TEAM, matchId: MATCH }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}?error=no-encontrado`,
      );

      composition.restoreMatchOf.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });
      await expect(restoreMatchAction(form({ teamId: TEAM, matchId: MATCH }))).rejects.toThrow(
        `NEXT_REDIRECT:${CALENDAR}?error=no-disponible`,
      );
    });

    it("sends an expired session to login", async () => {
      composition.archiveMatchOf.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
      await expect(archiveMatchAction(form({ teamId: TEAM, matchId: MATCH }))).rejects.toThrow(
        "NEXT_REDIRECT:/entrar?sesion=caducada",
      );
    });
  });
});
