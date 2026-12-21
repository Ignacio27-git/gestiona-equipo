import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  pushEventsAction: vi.fn(),
  releaseRecordingAction: vi.fn(),
}));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => actions);

import { createActionTransport } from "./sync-transport";

const FENCE = { deviceId: "d1", epoch: 4 };
const EVENT = { id: "e1", at: 1, type: "clock-paused" } as const;

beforeEach(() => {
  actions.pushEventsAction.mockReset();
  actions.releaseRecordingAction.mockReset();
});

describe("createActionTransport.push", () => {
  it("sends the team, match, events and claim token and returns the outcomes and the log", async () => {
    const results = [{ eventId: "e1", status: "stored", sequence: 1 }];
    actions.pushEventsAction.mockResolvedValue({ ok: true, results, log: [{ ...EVENT, sequence: 1 }] });
    const answer = await createActionTransport("t1").push("m1", [EVENT], FENCE);
    expect(actions.pushEventsAction).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1", events: [EVENT], fence: FENCE });
    expect(answer).toEqual({ ok: true, results, log: [{ ...EVENT, sequence: 1 }] });
  });

  it("maps an expired session refusal to a session-expired failure", async () => {
    actions.pushEventsAction.mockResolvedValue({ ok: false, code: "sin-sesion", message: "", retryable: false });
    expect(await createActionTransport("t1").push("m1", [EVENT], FENCE)).toEqual({ ok: false, reason: "session-expired" });
  });

  it("maps any other refusal to unavailable, whether retryable or not", async () => {
    actions.pushEventsAction.mockResolvedValue({ ok: false, code: "no-disponible", message: "", retryable: true });
    expect(await createActionTransport("t1").push("m1", [EVENT], FENCE)).toEqual({ ok: false, reason: "unavailable" });
    actions.pushEventsAction.mockResolvedValue({ ok: false, code: "datos-invalidos", message: "", retryable: false });
    expect(await createActionTransport("t1").push("m1", [EVENT], FENCE)).toEqual({ ok: false, reason: "unavailable" });
  });

  it("lets a network error reach the cycle, which treats it as transient", async () => {
    actions.pushEventsAction.mockRejectedValue(new Error("offline"));
    await expect(createActionTransport("t1").push("m1", [EVENT], FENCE)).rejects.toThrow("offline");
  });
});

describe("createActionTransport.release", () => {
  it("releases with the device and epoch", async () => {
    actions.releaseRecordingAction.mockResolvedValue({ ok: true });
    expect(await createActionTransport("t1").release("m1", FENCE)).toEqual({ ok: true });
    expect(actions.releaseRecordingAction).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1", deviceId: "d1", epoch: 4 });
  });

  it.each([
    ["partido-reservado", "claim-lost"],
    ["partido-no-terminado", "not-over"],
    ["sin-sesion", "session-expired"],
    ["no-disponible", "unavailable"],
  ] as const)("maps the refusal %s to %s", async (code, reason) => {
    actions.releaseRecordingAction.mockResolvedValue({ ok: false, code, message: "", retryable: false });
    expect(await createActionTransport("t1").release("m1", FENCE)).toEqual({ ok: false, reason });
  });
});
