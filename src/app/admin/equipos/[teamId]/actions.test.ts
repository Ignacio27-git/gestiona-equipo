// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({ importRfafTeam: vi.fn() }));
vi.mock("@/composition", () => composition);

import { importRfafTeamAction, type RfafImportState } from "@/app/admin/equipos/[teamId]/actions";

const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const CAL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?x=1";
const TEAM = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1";
const IDLE: RfafImportState = { kind: "idle" };
const SUMMARY = { playersAdded: 12, playersSkipped: 1, matchesAdded: 9, matchesSkipped: 2, fixturesWithoutDate: 3, linksAlreadyRegistered: false };

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("importRfafTeamAction", () => {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));

  beforeEach(() => composition.importRfafTeam.mockReset());
  afterEach(() => spies.forEach((spy) => spy.mockClear()));

  it("reads only the team id and the two links, and answers the five counts (RI-2 S3)", async () => {
    composition.importRfafTeam.mockResolvedValue({ ok: true, value: SUMMARY });

    const state = await importRfafTeamAction(IDLE, form({ teamId: TEAM_ID, calendarUrl: CAL, teamUrl: TEAM, players: "Ana", counts: "99" }));

    expect(composition.importRfafTeam).toHaveBeenCalledWith({ teamId: TEAM_ID, calendarUrl: CAL, teamUrl: TEAM });
    expect(state).toEqual({ kind: "done", summary: SUMMARY });
  });

  it("treats missing fields as empty text, so a team with stored links posts nothing else", async () => {
    composition.importRfafTeam.mockResolvedValue({ ok: true, value: SUMMARY });

    await importRfafTeamAction(IDLE, form({ teamId: TEAM_ID }));

    expect(composition.importRfafTeam).toHaveBeenCalledWith({ teamId: TEAM_ID, calendarUrl: "", teamUrl: "" });
  });

  it.each([
    [{ kind: "import", reason: "blocked" }, "La RFAF ha rechazado la consulta. Espera un rato antes de volver a probar."],
    [{ kind: "import", reason: "limit-exceeded" }, "La consulta a la RFAF necesitaba demasiadas peticiones y se ha detenido."],
    [{ kind: "import", reason: "misconfigured" }, "RFAF no disponible: la conexión con la RFAF no está configurada."],
    [{ kind: "import", reason: "unavailable" }, "RFAF no disponible en este momento. Inténtalo de nuevo más tarde."],
    [{ kind: "import", reason: "unexpected-page" }, "La RFAF ha devuelto una página que no reconocemos. Revisa los enlaces."],
    [{ kind: "unavailable" }, "No se ha podido completar la operación. Inténtalo de nuevo."],
    [{ kind: "forbidden" }, "No tienes permiso para hacer esto."],
    [
      { kind: "invalid", issues: [{ field: "calendarUrl", code: "invalid" }] },
      "El enlace del calendario no es válido. Pega la dirección de la página del calendario en rfaf.es.",
    ],
  ])("maps %j to a Spanish message and no success summary (RI-11)", async (error, message) => {
    composition.importRfafTeam.mockResolvedValue({ ok: false, error });

    const state = await importRfafTeamAction(IDLE, form({ teamId: TEAM_ID, calendarUrl: CAL, teamUrl: TEAM }));

    expect(state).toEqual({ kind: "error", message, urls: { calendarUrl: CAL, teamUrl: TEAM } });
  });

  it("writes no console output on success or failure (RI-10)", async () => {
    composition.importRfafTeam.mockResolvedValueOnce({ ok: true, value: SUMMARY });
    composition.importRfafTeam.mockResolvedValueOnce({ ok: false, error: { kind: "unavailable" } });

    await importRfafTeamAction(IDLE, form({ teamId: TEAM_ID }));
    await importRfafTeamAction(IDLE, form({ teamId: TEAM_ID }));

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
