// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({ importRfafTeam: vi.fn(), refreshRfafTeam: vi.fn() }));
vi.mock("@/composition", () => composition);

import {
  importRfafTeamAction,
  refreshRfafTeamAction,
  type RfafImportState,
  type RfafRefreshState,
} from "@/app/admin/equipos/[teamId]/actions";

const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const CAL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?x=1";
const TEAM = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1";
const IDLE: RfafImportState = { kind: "idle" };
const SUMMARY = {
  playersAdded: 12,
  playersLinked: 4,
  playersSkipped: 1,
  matchesAdded: 9,
  matchesLinked: 2,
  matchesSkipped: 2,
  fixturesWithoutDate: 3,
  linksAlreadyRegistered: false,
};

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

describe("refreshRfafTeamAction", () => {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  const IDLE_REFRESH: RfafRefreshState = { kind: "idle" };
  const FINGERPRINT = "a".repeat(64);
  const PLAN = {
    additions: { players: [{ name: "Ana", sourceRef: "p:ana" }], matches: [] },
    links: { players: [], matches: [] },
    warnings: [],
    fixturesWithoutDate: 0,
  };

  beforeEach(() => composition.refreshRfafTeam.mockReset());
  afterEach(() => spies.forEach((spy) => spy.mockClear()));

  it("previews with only the team id and shows the plan with its fingerprint (RR-2)", async () => {
    composition.refreshRfafTeam.mockResolvedValue({ ok: true, value: { kind: "preview", plan: PLAN, fingerprint: FINGERPRINT, stale: false } });

    const state = await refreshRfafTeamAction(IDLE_REFRESH, form({ teamId: TEAM_ID, step: "preview", players: "Injected", fingerprint: "zzz" }));

    expect(composition.refreshRfafTeam).toHaveBeenCalledWith({ teamId: TEAM_ID, step: "preview" });
    expect(state).toEqual({ kind: "preview", plan: PLAN, fingerprint: FINGERPRINT, stale: false });
  });

  it("confirms with only the team id and the fingerprint, ignoring any plan or names in the form (RR-3, RR-8 S4)", async () => {
    composition.refreshRfafTeam.mockResolvedValue({ ok: true, value: { kind: "done", summary: SUMMARY } });

    const state = await refreshRfafTeamAction(
      IDLE_REFRESH,
      form({ teamId: TEAM_ID, step: "confirm", fingerprint: FINGERPRINT, players: "Injected", plan: "{}" }),
    );

    expect(composition.refreshRfafTeam).toHaveBeenCalledWith({ teamId: TEAM_ID, step: "confirm", fingerprint: FINGERPRINT });
    expect(state).toEqual({ kind: "done", summary: SUMMARY });
  });

  it("returns a fresh preview marked stale when the confirmation no longer matches (RR-8 S2)", async () => {
    composition.refreshRfafTeam.mockResolvedValue({ ok: true, value: { kind: "preview", plan: PLAN, fingerprint: "b".repeat(64), stale: true } });

    const state = await refreshRfafTeamAction(IDLE_REFRESH, form({ teamId: TEAM_ID, step: "confirm", fingerprint: FINGERPRINT }));

    expect(state).toEqual({ kind: "preview", plan: PLAN, fingerprint: "b".repeat(64), stale: true });
  });

  it("any step other than confirm is a preview, so a crafted step cannot write", async () => {
    composition.refreshRfafTeam.mockResolvedValue({ ok: true, value: { kind: "preview", plan: PLAN, fingerprint: FINGERPRINT, stale: false } });

    await refreshRfafTeamAction(IDLE_REFRESH, form({ teamId: TEAM_ID, step: "apply", fingerprint: FINGERPRINT }));
    await refreshRfafTeamAction(IDLE_REFRESH, form({ teamId: TEAM_ID }));

    expect(composition.refreshRfafTeam).toHaveBeenNthCalledWith(1, { teamId: TEAM_ID, step: "preview" });
    expect(composition.refreshRfafTeam).toHaveBeenNthCalledWith(2, { teamId: TEAM_ID, step: "preview" });
  });

  it.each([
    [{ kind: "forbidden" }, "No tienes permiso para hacer esto."],
    [{ kind: "unauthenticated" }, "Tu sesión ha caducado. Vuelve a entrar."],
    [{ kind: "no-source" }, "Este equipo no tiene enlaces de la RFAF guardados, así que no se puede actualizar."],
    [{ kind: "import", reason: "misconfigured" }, "RFAF no disponible: la conexión con la RFAF no está configurada."],
    [{ kind: "import", reason: "blocked" }, "La RFAF ha rechazado la consulta. Espera un rato antes de volver a probar."],
    [{ kind: "unavailable" }, "No se ha podido completar la operación. Inténtalo de nuevo."],
  ])("maps %j to a Spanish message with no plan (RR-9 S1)", async (error, message) => {
    composition.refreshRfafTeam.mockResolvedValue({ ok: false, error });

    expect(await refreshRfafTeamAction(IDLE_REFRESH, form({ teamId: TEAM_ID, step: "preview" }))).toEqual({ kind: "error", message });
  });

  it("writes no console output on any outcome (RR-3 S1)", async () => {
    composition.refreshRfafTeam.mockResolvedValueOnce({ ok: true, value: { kind: "preview", plan: PLAN, fingerprint: FINGERPRINT, stale: false } });
    composition.refreshRfafTeam.mockResolvedValueOnce({ ok: false, error: { kind: "unavailable" } });

    await refreshRfafTeamAction(IDLE_REFRESH, form({ teamId: TEAM_ID, step: "preview" }));
    await refreshRfafTeamAction(IDLE_REFRESH, form({ teamId: TEAM_ID, step: "confirm", fingerprint: FINGERPRINT }));

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
