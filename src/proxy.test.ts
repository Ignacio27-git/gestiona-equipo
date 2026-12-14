// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshSession } = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock("@/composition/proxy", () => ({ refreshSession }));

import { config, proxy } from "@/proxy";

function session(authenticated: boolean) {
  const apply = vi.fn((response: NextResponse) => {
    response.headers.set("x-session-applied", "yes");
    return response;
  });
  refreshSession.mockResolvedValue({ authenticated, apply });
  return apply;
}

const at = (path: string) => new NextRequest(`http://localhost:3100${path}`);

describe("proxy", () => {
  beforeEach(() => refreshSession.mockReset());

  it("redirects an anonymous request for my teams to login with a safe next (S-AS-5)", async () => {
    session(false);

    const response = await proxy(at("/equipos"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3100/entrar?next=%2Fequipos");
  });

  it("redirects an anonymous request for any admin route to login (S-AS-5)", async () => {
    session(false);

    const response = await proxy(at("/admin/equipos/abc?x=1"));

    expect(response.headers.get("location")).toBe(
      "http://localhost:3100/entrar?next=%2Fadmin%2Fequipos%2Fabc%3Fx%3D1",
    );
  });

  it("keeps the redirect on this origin even when the path looks like another host", async () => {
    session(false);

    const response = await proxy(at("/admin//evil.example"));

    expect(new URL(response.headers.get("location")!).origin).toBe("http://localhost:3100");
  });

  it("redirects an authenticated request for login to my teams (S-AS-6)", async () => {
    session(true);

    const response = await proxy(at("/entrar"));

    expect(response.headers.get("location")).toBe("http://localhost:3100/equipos");
  });

  it("lets an authenticated request through", async () => {
    session(true);

    const response = await proxy(at("/equipos"));

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets an anonymous visitor reach the login screen", async () => {
    session(false);

    const response = await proxy(at("/entrar"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("applies the refreshed session to redirects and to pass-through responses alike", async () => {
    const redirectApply = session(false);
    const redirected = await proxy(at("/equipos"));
    expect(redirectApply).toHaveBeenCalledTimes(1);
    expect(redirected.headers.get("x-session-applied")).toBe("yes");

    const nextApply = session(true);
    const passed = await proxy(at("/equipos"));
    expect(nextApply).toHaveBeenCalledTimes(1);
    expect(passed.headers.get("x-session-applied")).toBe("yes");
  });
});

describe("proxy matcher", () => {
  const patterns = [config.matcher].flat() as string[];

  it("covers login, my teams and admin, and never the public home or the showcase", () => {
    expect(patterns).toEqual(expect.arrayContaining(["/entrar", "/equipos/:path*", "/admin/:path*"]));
    expect(patterns).not.toContain("/");
    expect(patterns.join(" ")).not.toContain("muestrario");
  });
});
