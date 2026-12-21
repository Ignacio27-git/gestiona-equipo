// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({
  recordLiveEventAs: vi.fn(),
  pushEventsAs: vi.fn(),
  claimRecordingAs: vi.fn(),
  takeOverRecordingAs: vi.fn(),
  releaseRecordingAs: vi.fn(),
}));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import {
  claimRecordingAction,
  pushEventsAction,
  recordLiveEventAction,
  releaseRecordingAction,
  takeOverRecordingAction,
} from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";

const INPUT = { teamId: "t1", matchId: "m1", event: { id: "e1", at: 5, type: "period-started" } };
const LOG = [{ id: "e1", at: 5, type: "period-started", sequence: 1 }];

const DEVICE = "d0000000-0000-4000-8000-00000000000d";
const FENCE = { deviceId: DEVICE, epoch: 2 };

beforeEach(() => {
  for (const fn of Object.values(composition)) fn.mockReset();
  redirect.mockClear();
});

describe("recordLiveEventAction", () => {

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

describe("recordLiveEventAction with a claim token (S47.3, S47.4)", () => {
  it("forwards a well-formed fence to the composition", async () => {
    composition.recordLiveEventAs.mockResolvedValue({ ok: true, value: { log: LOG } });

    expect(await recordLiveEventAction({ ...INPUT, fence: { ...FENCE, extra: "x" } } as never)).toEqual({ ok: true, log: LOG });

    expect(composition.recordLiveEventAs).toHaveBeenCalledWith({ ...INPUT, fence: FENCE });
  });

  it("refuses a malformed fence without reaching the composition", async () => {
    for (const fence of [null, "x", { deviceId: "nope", epoch: 1 }, { deviceId: DEVICE, epoch: -1 }]) {
      expect(await recordLiveEventAction({ ...INPUT, fence } as never)).toMatchObject({ ok: false, code: "datos-invalidos", retryable: false });
    }
    expect(composition.recordLiveEventAs).not.toHaveBeenCalled();
  });

  it("tells the lineup editor another device is recording, with no retry", async () => {
    composition.recordLiveEventAs.mockResolvedValue({ ok: false, error: { kind: "claim-lost" } });

    expect(await recordLiveEventAction({ ...INPUT, fence: FENCE } as never)).toEqual({
      ok: false,
      code: "partido-reservado",
      message: "Otro dispositivo está registrando este partido.",
      retryable: false,
    });
  });
});

const BATCH = { teamId: "t1", matchId: "m1", events: [{ id: "e1" }, { id: "e2" }], fence: FENCE };

describe("pushEventsAction (ES-1)", () => {
  it("passes the batch and the fence and returns the outcomes and the log, with no redirect", async () => {
    const results = [
      { eventId: "e1", status: "stored", sequence: 1 },
      { eventId: "e2", status: "already-present", sequence: 2 },
    ];
    composition.pushEventsAs.mockResolvedValue({ results, log: LOG });

    const answer = await pushEventsAction({ ...BATCH, extra: "x" } as never);

    expect(answer).toEqual({ ok: true, results, log: LOG });
    expect(composition.pushEventsAs).toHaveBeenCalledWith(BATCH);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("adds the Spanish message to a rejection and keeps the other outcomes as they are", async () => {
    composition.pushEventsAs.mockResolvedValue({
      results: [
        { eventId: "e1", status: "rejected", reason: "event-not-allowed" },
        { eventId: "e2", status: "skipped" },
      ],
      log: null,
    });

    expect(await pushEventsAction(BATCH)).toEqual({
      ok: true,
      results: [
        { eventId: "e1", status: "rejected", reason: "event-not-allowed", message: "Esa acción no se puede registrar en el partido en directo." },
        { eventId: "e2", status: "skipped" },
      ],
      log: null,
    });
  });

  it("never redirects on an expired session: the outcomes say session-expired", async () => {
    const results = [{ eventId: "e1", status: "transient", reason: "session-expired" }];
    composition.pushEventsAs.mockResolvedValue({ results, log: null });

    expect(await pushEventsAction({ ...BATCH, events: [{ id: "e1" }] })).toEqual({ ok: true, results, log: null });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sends no fence for a device that holds no claim", async () => {
    composition.pushEventsAs.mockResolvedValue({ results: [], log: null });
    const unfenced = { teamId: BATCH.teamId, matchId: BATCH.matchId, events: BATCH.events };

    await pushEventsAction(unfenced);

    expect(composition.pushEventsAs).toHaveBeenCalledWith(unfenced);
  });

  it("answers a malformed call with a closed error, without reaching the composition", async () => {
    for (const input of [null, "x", { ...BATCH, events: "nope" }, { ...BATCH, events: undefined }, { ...BATCH, fence: { deviceId: "x", epoch: 1 } }]) {
      expect(await pushEventsAction(input as never)).toMatchObject({ ok: false, code: "datos-invalidos", retryable: false });
    }
    expect(composition.pushEventsAs).not.toHaveBeenCalled();
  });

  it("answers a retryable closed error when the composition throws, without backend text", async () => {
    composition.pushEventsAs.mockRejectedValue(new Error("secret detail"));

    expect(await pushEventsAction(BATCH)).toEqual({
      ok: false,
      code: "no-disponible",
      message: "No se ha podido completar la operación. Inténtalo de nuevo.",
      retryable: true,
    });
  });
});

const CLAIM = { teamId: "t1", matchId: "m1", deviceId: DEVICE };

describe("claim actions (MRC-2, MRC-4, MRC-7)", () => {
  it("claims and returns the answer of the server", async () => {
    composition.claimRecordingAs.mockResolvedValue({ ok: true, value: { status: "granted", epoch: 3 } });

    expect(await claimRecordingAction({ ...CLAIM, extra: "x" } as never)).toEqual({ ok: true, claim: { status: "granted", epoch: 3 } });
    expect(composition.claimRecordingAs).toHaveBeenCalledWith(CLAIM);
  });

  it("reports another device's claim with its times", async () => {
    const claim = { status: "held-by-other", epoch: 2, claimedAt: "2026-12-21T10:00:00Z", syncedAt: null };
    composition.claimRecordingAs.mockResolvedValue({ ok: true, value: claim });

    expect(await claimRecordingAction(CLAIM)).toEqual({ ok: true, claim });
  });

  it("answers an expired session without redirecting", async () => {
    composition.claimRecordingAs.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });

    expect(await claimRecordingAction(CLAIM)).toMatchObject({ ok: false, code: "sin-sesion", retryable: false });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("marks an unavailable store as retryable and never leaks backend text when the composition throws", async () => {
    composition.claimRecordingAs.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });
    expect(await claimRecordingAction(CLAIM)).toMatchObject({ ok: false, code: "no-disponible", retryable: true });

    composition.claimRecordingAs.mockRejectedValue(new Error("secret detail"));
    expect(await claimRecordingAction(CLAIM)).toEqual({ ok: false, code: "no-disponible", message: expect.not.stringContaining("secret"), retryable: true });
  });

  it("takes over with the epoch the coach confirmed and returns the new epoch", async () => {
    composition.takeOverRecordingAs.mockResolvedValue({ ok: true, value: { epoch: 4 } });

    expect(await takeOverRecordingAction({ ...CLAIM, expectedEpoch: 3 })).toEqual({ ok: true, epoch: 4 });
    expect(composition.takeOverRecordingAs).toHaveBeenCalledWith({ ...CLAIM, expectedEpoch: 3 });
  });

  it("answers a moved epoch as partido-reservado so the dialog re-reads the claim (S43.2)", async () => {
    composition.takeOverRecordingAs.mockResolvedValue({ ok: false, error: { kind: "claim-lost" } });

    expect(await takeOverRecordingAction({ ...CLAIM, expectedEpoch: 3 })).toMatchObject({ ok: false, code: "partido-reservado", retryable: false });
  });

  it("releases and answers plain success; a match that has not ended is refused (S51.1)", async () => {
    composition.releaseRecordingAs.mockResolvedValue({ ok: true, value: { released: true } });
    expect(await releaseRecordingAction({ ...CLAIM, epoch: 3 })).toEqual({ ok: true });
    expect(composition.releaseRecordingAs).toHaveBeenCalledWith({ ...CLAIM, epoch: 3 });

    composition.releaseRecordingAs.mockResolvedValue({ ok: false, error: { kind: "match-not-over" } });
    expect(await releaseRecordingAction({ ...CLAIM, epoch: 3 })).toMatchObject({ ok: false, code: "partido-no-terminado", retryable: false });
  });

  it("answers a malformed call with a closed error before the composition", async () => {
    for (const input of [null, "x", 4]) {
      expect(await claimRecordingAction(input as never)).toMatchObject({ ok: false, code: "datos-invalidos" });
      expect(await takeOverRecordingAction(input as never)).toMatchObject({ ok: false, code: "datos-invalidos" });
      expect(await releaseRecordingAction(input as never)).toMatchObject({ ok: false, code: "datos-invalidos" });
    }
    expect(composition.claimRecordingAs).not.toHaveBeenCalled();
  });
});
