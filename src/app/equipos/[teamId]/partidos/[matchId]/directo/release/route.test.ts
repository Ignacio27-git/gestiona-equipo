// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ releaseRecordingAction: vi.fn() }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => actions);

import { POST } from "./route";

const CONTEXT = { params: Promise.resolve({ teamId: "t1", matchId: "m1" }) };
const request = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://club.example/equipos/t1/partidos/m1/directo/release", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://club.example", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => {
  actions.releaseRecordingAction.mockReset();
});

describe("POST /equipos/[teamId]/partidos/[matchId]/directo/release (MRC-7, PD-8)", () => {
  it("releases through the same use case as the action, with the team and match of the URL", async () => {
    actions.releaseRecordingAction.mockResolvedValue({ ok: true });
    const response = await POST(request({ deviceId: "d1", epoch: 4, teamId: "evil", matchId: "evil" }), CONTEXT);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(actions.releaseRecordingAction).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1", deviceId: "d1", epoch: 4 });
  });

  it.each([
    ["partido-reservado", 409],
    ["partido-no-terminado", 409],
    ["sin-sesion", 401],
    ["datos-invalidos", 400],
    ["no-disponible", 503],
  ] as const)("answers the refusal %s as JSON with status %i", async (code, status) => {
    const refusal = { ok: false, code, message: "x", retryable: false };
    actions.releaseRecordingAction.mockResolvedValue(refusal);
    const response = await POST(request({ deviceId: "d1", epoch: 4 }), CONTEXT);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(refusal);
  });

  it("refuses a body that is not JSON, without reaching the use case", async () => {
    const response = await POST(request("not json"), CONTEXT);
    expect(response.status).toBe(400);
    expect(actions.releaseRecordingAction).not.toHaveBeenCalled();
  });

  it("refuses a request from another origin, without reaching the use case", async () => {
    const response = await POST(request({ deviceId: "d1", epoch: 4 }, { origin: "https://evil.example" }), CONTEXT);
    expect(response.status).toBe(403);
    expect(actions.releaseRecordingAction).not.toHaveBeenCalled();
  });

  it("accepts a request from the same origin", async () => {
    actions.releaseRecordingAction.mockResolvedValue({ ok: true });
    expect((await POST(request({ deviceId: "d1", epoch: 4 }, { origin: "https://club.example" }), CONTEXT)).status).toBe(200);
  });

  it("refuses a request without an Origin header, without reaching the use case", async () => {
    const bare = new Request("https://club.example/equipos/t1/partidos/m1/directo/release", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deviceId: "d1", epoch: 4 }),
    });
    const response = await POST(bare, CONTEXT);
    expect(response.status).toBe(403);
    expect(actions.releaseRecordingAction).not.toHaveBeenCalled();
  });

  it("answers 503 when the use case throws", async () => {
    actions.releaseRecordingAction.mockImplementation(async () => {
      throw new Error("boom");
    });
    expect((await POST(request({ deviceId: "d1", epoch: 4 }), CONTEXT)).status).toBe(503);
  });
});
