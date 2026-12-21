import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  claimRecordingAction: vi.fn(),
  takeOverRecordingAction: vi.fn(),
}));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => actions);

import { createClaimTransport } from "./claim-transport";

beforeEach(() => {
  actions.claimRecordingAction.mockReset();
  actions.takeOverRecordingAction.mockReset();
});

describe("createClaimTransport.claim", () => {
  it("sends the team, match and device and returns the server's answer", async () => {
    const claim = { status: "granted", epoch: 3 };
    actions.claimRecordingAction.mockResolvedValue({ ok: true, claim });
    const answer = await createClaimTransport("t1").claim("m1", "d1");
    expect(actions.claimRecordingAction).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1", deviceId: "d1" });
    expect(answer).toEqual({ ok: true, response: claim });
  });

  it("returns a held-by-other answer untouched", async () => {
    const claim = { status: "held-by-other", epoch: 2, claimedAt: "2026-12-21T10:00:00Z", syncedAt: null };
    actions.claimRecordingAction.mockResolvedValue({ ok: true, claim });
    expect(await createClaimTransport("t1").claim("m1", "d1")).toEqual({ ok: true, response: claim });
  });

  it.each([
    ["sin-sesion", "session-expired"],
    ["no-disponible", "unavailable"],
    ["sin-permiso", "refused"],
    ["no-encontrado", "refused"],
  ] as const)("maps the refusal %s to %s and keeps the Spanish text", async (code, reason) => {
    actions.claimRecordingAction.mockResolvedValue({ ok: false, code, message: `texto ${code}`, retryable: false });
    expect(await createClaimTransport("t1").claim("m1", "d1")).toEqual({ ok: false, reason, message: `texto ${code}` });
  });

  it("lets a network error reach the gate, which treats it as unavailable", async () => {
    actions.claimRecordingAction.mockRejectedValue(new Error("offline"));
    await expect(createClaimTransport("t1").claim("m1", "d1")).rejects.toThrow("offline");
  });
});

describe("createClaimTransport.takeOver", () => {
  it("sends the epoch the coach saw and returns the new epoch", async () => {
    actions.takeOverRecordingAction.mockResolvedValue({ ok: true, epoch: 5 });
    const answer = await createClaimTransport("t1").takeOver("m1", "d1", 4);
    expect(actions.takeOverRecordingAction).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1", deviceId: "d1", expectedEpoch: 4 });
    expect(answer).toEqual({ ok: true, epoch: 5 });
  });

  it.each([
    ["partido-reservado", "epoch-moved"],
    ["sin-sesion", "session-expired"],
    ["no-disponible", "unavailable"],
    ["sin-permiso", "refused"],
  ] as const)("maps the refusal %s to %s", async (code, reason) => {
    actions.takeOverRecordingAction.mockResolvedValue({ ok: false, code, message: `texto ${code}`, retryable: false });
    expect(await createClaimTransport("t1").takeOver("m1", "d1", 4)).toEqual({ ok: false, reason, message: `texto ${code}` });
  });
});
