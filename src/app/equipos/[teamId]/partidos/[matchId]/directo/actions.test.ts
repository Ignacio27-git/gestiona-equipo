// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({ recordLiveEventAs: vi.fn() }));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import { recordLiveEventAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";

const INPUT = { teamId: "t1", matchId: "m1", event: { id: "e1", at: 5, type: "period-started" } };
const LOG = [{ id: "e1", at: 5, type: "period-started", sequence: 1 }];

describe("recordLiveEventAction", () => {
  beforeEach(() => {
    composition.recordLiveEventAs.mockReset();
    redirect.mockClear();
  });

  it("returns the fresh log of one appended event and nothing else (no redirect, no revalidation)", async () => {
    composition.recordLiveEventAs.mockResolvedValue({ ok: true, value: { log: LOG } });

    expect(await recordLiveEventAction(INPUT)).toEqual({ ok: true, log: LOG });
    expect(composition.recordLiveEventAs).toHaveBeenCalledOnce();
    expect(composition.recordLiveEventAs).toHaveBeenCalledWith(INPUT);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("passes only the three known fields, whatever else the client sends", async () => {
    composition.recordLiveEventAs.mockResolvedValue({ ok: true, value: { log: LOG } });

    await recordLiveEventAction({ ...INPUT, extra: "x", team: { admin: true } } as never);

    expect(composition.recordLiveEventAs).toHaveBeenCalledWith(INPUT);
  });

  it("answers a malformed call with a closed error, without reaching the composition", async () => {
    for (const input of [null, undefined, "x", 4, []]) {
      expect(await recordLiveEventAction(input as never)).toMatchObject({ ok: false, code: "datos-invalidos", retryable: false });
    }
    expect(composition.recordLiveEventAs).not.toHaveBeenCalled();
  });

  it("maps typed refusals to a closed code, its Spanish text and no retry", async () => {
    const cases = [
      [{ kind: "undo-not-allowed" }, "deshacer-no-permitido", "Ya no se puede deshacer el final de ese periodo."],
      [{ kind: "match-started" }, "partido-iniciado", "El partido ya ha empezado: la convocatoria y los invitados no se pueden cambiar."],
      [{ kind: "event-not-allowed" }, "evento-no-permitido", "Esa acción no se puede registrar en el partido en directo."],
      [{ kind: "not-found" }, "no-encontrado", "No se ha encontrado lo que buscas."],
      [{ kind: "invalid", issues: [{ field: "playerId", code: "unknown-player" }] }, "jugador-desconocido", expect.any(String)],
    ] as const;
    for (const [error, code, message] of cases) {
      composition.recordLiveEventAs.mockResolvedValue({ ok: false, error });
      expect(await recordLiveEventAction(INPUT)).toEqual({ ok: false, code, message, retryable: false });
    }
  });

  it("marks an unavailable store as retryable: the same event can be sent again (S4.18)", async () => {
    composition.recordLiveEventAs.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    expect(await recordLiveEventAction(INPUT)).toEqual({
      ok: false,
      code: "no-disponible",
      message: "No se ha podido completar la operación. Inténtalo de nuevo.",
      retryable: true,
    });
  });

  it("sends an expired session to login", async () => {
    composition.recordLiveEventAs.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });

    await expect(recordLiveEventAction(INPUT)).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("never lets backend text out when the composition throws", async () => {
    composition.recordLiveEventAs.mockRejectedValue(new Error("secret detail"));

    const result = await recordLiveEventAction(INPUT);

    expect(result).toEqual({ ok: false, code: "no-disponible", message: expect.not.stringContaining("secret"), retryable: true });
  });
});
