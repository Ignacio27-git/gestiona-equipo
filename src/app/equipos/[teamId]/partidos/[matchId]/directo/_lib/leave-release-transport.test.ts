import { describe, expect, it, vi } from "vitest";

import { createLeaveReleaseSender } from "./leave-release-transport";

const FENCE = { deviceId: "d1", epoch: 4 };

const answer = (body: unknown, init: { status?: number; redirected?: boolean } = {}) => {
  const response = new Response(typeof body === "string" ? body : JSON.stringify(body), { status: init.status ?? 200 });
  Object.defineProperty(response, "redirected", { value: init.redirected ?? false });
  return response;
};

describe("createLeaveReleaseSender on pagehide (S49.5)", () => {
  it("queues one beacon with the device and epoch and does not use fetch; the answer is unknown", async () => {
    const fetcher = vi.fn();
    const beacon = vi.fn(() => true);
    expect(await createLeaveReleaseSender("t1", fetcher, beacon)("m1", FENCE, { unloading: true })).toEqual({ ok: false, reason: "unavailable" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(beacon).toHaveBeenCalledOnce();
    const [url, data] = beacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toBe("/equipos/t1/partidos/m1/directo/release");
    expect(data.type).toBe("application/json");
    expect(JSON.parse(await data.text())).toEqual({ deviceId: "d1", epoch: 4 });
  });

  it("falls back to fetch with keepalive when there is no beacon", async () => {
    const fetcher = vi.fn(async () => answer({ ok: true }));
    await createLeaveReleaseSender("t1", fetcher, null)("m1", FENCE, { unloading: true });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("never throws when the beacon does", async () => {
    const beacon = vi.fn(() => {
      throw new Error("blocked");
    });
    expect(await createLeaveReleaseSender("t1", vi.fn(), beacon)("m1", FENCE, { unloading: true })).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("createLeaveReleaseSender (MRC-7, PD-8, R4.17)", () => {
  it("posts the device and epoch to the release route with keepalive, so the request survives the page closing", async () => {
    const fetcher = vi.fn(async () => answer({ ok: true }));
    expect(await createLeaveReleaseSender("t1", fetcher, null)("m1", FENCE)).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/equipos/t1/partidos/m1/directo/release");
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "same-origin" });
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ deviceId: "d1", epoch: 4 });
  });

  it.each([
    ["partido-reservado", "claim-lost"],
    ["partido-no-terminado", "not-over"],
    ["sin-sesion", "session-expired"],
    ["no-disponible", "unavailable"],
    ["datos-invalidos", "unavailable"],
  ] as const)("maps the refusal %s to %s", async (code, reason) => {
    const fetcher = vi.fn(async () => answer({ ok: false, code, message: "", retryable: false }, { status: 409 }));
    expect(await createLeaveReleaseSender("t1", fetcher)("m1", FENCE)).toEqual({ ok: false, reason });
  });

  it("treats a network error, a redirect to sign in and a body that is not the expected answer as unavailable, never throwing", async () => {
    expect(await createLeaveReleaseSender("t1", vi.fn(async () => Promise.reject(new Error("offline"))))("m1", FENCE)).toEqual({ ok: false, reason: "unavailable" });
    expect(await createLeaveReleaseSender("t1", vi.fn(async () => answer("<html>", { redirected: true })))("m1", FENCE)).toEqual({ ok: false, reason: "unavailable" });
    expect(await createLeaveReleaseSender("t1", vi.fn(async () => answer({ unexpected: true })))("m1", FENCE)).toEqual({ ok: false, reason: "unavailable" });
  });
});
