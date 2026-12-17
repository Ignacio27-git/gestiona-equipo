// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({ previewRfafTeam: vi.fn(), createRfafTeam: vi.fn() }));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import {
  createRfafTeamAction,
  previewRfafTeamAction,
  type RfafPreviewState,
} from "@/app/admin/equipos/nuevo/rfaf/actions";

const CAL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?x=1";
const TEAM = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1";
const IDLE: RfafPreviewState = { kind: "idle", seq: 0 };
const PREVIEW = { teamName: "Benjamín A", players: [{ name: "Ana Pérez" }], fixtures: [] };

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("RFAF onboarding actions", () => {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));

  beforeEach(() => {
    Object.values(composition).forEach((fn) => fn.mockReset());
    redirect.mockClear();
  });
  afterEach(() => spies.forEach((spy) => spy.mockClear()));

  it("passes only the two links to the preview and keeps them with a new sequence number", async () => {
    composition.previewRfafTeam.mockResolvedValue({ ok: true, value: PREVIEW });

    const state = await previewRfafTeamAction({ kind: "idle", seq: 4 }, form({ calendarUrl: CAL, teamUrl: TEAM, players: "x" }));

    expect(composition.previewRfafTeam).toHaveBeenCalledWith({ calendarUrl: CAL, teamUrl: TEAM });
    expect(state).toEqual({ kind: "preview", seq: 5, urls: { calendarUrl: CAL, teamUrl: TEAM }, preview: PREVIEW });
  });

  it("answers a refusal with its Spanish message and keeps the typed links", async () => {
    composition.previewRfafTeam.mockResolvedValue({ ok: false, error: { kind: "forbidden" } });

    expect(await previewRfafTeamAction(IDLE, form({ calendarUrl: CAL, teamUrl: TEAM }))).toEqual({
      kind: "error",
      seq: 1,
      urls: { calendarUrl: CAL, teamUrl: TEAM },
      message: "No tienes permiso para hacer esto.",
    });
  });

  it.each([
    [{ kind: "import", reason: "blocked" }, "La RFAF ha rechazado la consulta. Espera un rato antes de volver a probar."],
    [{ kind: "import", reason: "misconfigured" }, "RFAF no disponible: la conexión con la RFAF no está configurada."],
    [{ kind: "unavailable" }, "No se ha podido completar la operación. Inténtalo de nuevo."],
    [
      { kind: "invalid", issues: [{ field: "teamUrl", code: "invalid" }] },
      "El enlace del equipo no es válido. Pega la dirección de la página del equipo en rfaf.es.",
    ],
  ])("maps %j to a message without raw text", async (error, message) => {
    composition.previewRfafTeam.mockResolvedValue({ ok: false, error });

    const state = await previewRfafTeamAction(IDLE, form({ calendarUrl: CAL, teamUrl: TEAM }));

    expect(state).toMatchObject({ kind: "error", message });
  });

  it("treats missing form fields as empty text", async () => {
    composition.previewRfafTeam.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    await previewRfafTeamAction(IDLE, new FormData());

    expect(composition.previewRfafTeam).toHaveBeenCalledWith({ calendarUrl: "", teamUrl: "" });
  });

  it("confirm reads exactly the five text fields and opens the new team (S-RTO-12)", async () => {
    composition.createRfafTeam.mockResolvedValue({ ok: true, value: { id: "t-1" } });

    await expect(
      createRfafTeamAction(
        { error: null },
        form({ name: "Benjamín A", preset: "F7", kitName: "Local", calendarUrl: CAL, teamUrl: TEAM, players: "Ana", fixtures: "[]" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/equipos/t-1?aviso=creado");
    expect(composition.createRfafTeam).toHaveBeenCalledWith({
      name: "Benjamín A",
      preset: "F7",
      kitName: "Local",
      calendarUrl: CAL,
      teamUrl: TEAM,
    });
  });

  it("confirm keeps what was typed when refused", async () => {
    composition.createRfafTeam.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "kitName", code: "required" }] },
    });

    const state = await createRfafTeamAction(
      { error: null },
      form({ name: "A", preset: "F8", kitName: "", calendarUrl: CAL, teamUrl: TEAM }),
    );

    expect(state).toEqual({
      error: "Escribe el nombre de la primera equipación.",
      values: { name: "A", preset: "F8", kitName: "" },
    });
  });

  it("denied admin routes answer the forbidden message and write no console output (S-RTO-1, S-RTO-19)", async () => {
    composition.previewRfafTeam.mockResolvedValue({ ok: true, value: PREVIEW });
    composition.createRfafTeam.mockResolvedValue({ ok: false, error: { kind: "forbidden" } });

    await previewRfafTeamAction(IDLE, form({ calendarUrl: CAL, teamUrl: TEAM }));
    const refused = await createRfafTeamAction({ error: null }, form({ name: "A", preset: "F7", kitName: "L", calendarUrl: CAL, teamUrl: TEAM }));

    expect(refused.error).toBe("No tienes permiso para hacer esto.");
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
