// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { refreshAuthSession } = vi.hoisted(() => ({ refreshAuthSession: vi.fn() }));
vi.mock("@/infrastructure/supabase/proxy-session", () => ({ refreshAuthSession }));

import { refreshSession } from "@/composition/proxy";

describe("composition refreshSession", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "pk-test");
    refreshAuthSession.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("passes the request cookies and the env to the adapter and relays authentication", async () => {
    refreshAuthSession.mockResolvedValue({ authenticated: true });
    const request = new NextRequest("http://localhost/equipos", { headers: { cookie: "sb-token=old" } });

    const session = await refreshSession(request);

    expect(session.authenticated).toBe(true);
    expect(refreshAuthSession).toHaveBeenCalledWith(
      { url: "http://127.0.0.1:54321", publishableKey: "pk-test" },
      expect.objectContaining({ getAll: expect.any(Function), setAll: expect.any(Function) }),
    );
    expect(refreshAuthSession.mock.calls[0]![1].getAll()).toEqual([{ name: "sb-token", value: "old" }]);
  });

  it("copies refreshed cookies and cache headers onto whatever response is returned (S-AS-11)", async () => {
    refreshAuthSession.mockImplementation(async (_env, io) => {
      io.setAll([{ name: "sb-token", value: "fresh", options: { httpOnly: true, path: "/" } }], {
        "Cache-Control": "private, no-store",
      });
      return { authenticated: true };
    });
    const request = new NextRequest("http://localhost/equipos", { headers: { cookie: "sb-token=old" } });

    const session = await refreshSession(request);
    const response = session.apply(NextResponse.redirect("http://localhost/entrar"));

    expect(request.cookies.get("sb-token")?.value).toBe("fresh");
    expect(response.cookies.get("sb-token")?.value).toBe("fresh");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("leaves the response untouched when nothing was refreshed", async () => {
    refreshAuthSession.mockResolvedValue({ authenticated: false });
    const session = await refreshSession(new NextRequest("http://localhost/equipos"));

    const response = session.apply(NextResponse.next());

    expect(session.authenticated).toBe(false);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
