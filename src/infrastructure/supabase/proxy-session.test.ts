import { beforeEach, describe, expect, it, vi } from "vitest";

const { createServerClient } = vi.hoisted(() => ({ createServerClient: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient }));

import { refreshAuthSession } from "@/infrastructure/supabase/proxy-session";

const env = { url: "http://127.0.0.1:54321", publishableKey: "pk-test" };

type CookieHandlers = {
  getAll(): { name: string; value: string }[];
  setAll(cookies: { name: string; value: string; options: object }[], headers: Record<string, string>): void;
};

function stubClaims(result: { data: { claims: { sub?: string } } | null; error: unknown }, refreshed = false) {
  createServerClient.mockImplementation((_url: string, _key: string, options: { cookies: CookieHandlers }) => ({
    auth: {
      getClaims: async () => {
        if (refreshed) {
          options.cookies.setAll([{ name: "sb-token", value: "new", options: { httpOnly: true } }], {
            "Cache-Control": "no-store",
          });
        }
        return result;
      },
    },
  }));
}

describe("refreshAuthSession", () => {
  beforeEach(() => createServerClient.mockReset());

  it("builds the client from the env and the request cookie jar", async () => {
    stubClaims({ data: { claims: { sub: "u1" } }, error: null });
    const io = { getAll: () => [{ name: "sb-token", value: "old" }], setAll: vi.fn() };

    await refreshAuthSession(env, io);

    expect(createServerClient).toHaveBeenCalledWith(env.url, env.publishableKey, {
      cookies: expect.any(Object),
      cookieOptions: expect.objectContaining({ httpOnly: true }),
    });
    expect(createServerClient.mock.calls[0]![2].cookies.getAll()).toEqual([{ name: "sb-token", value: "old" }]);
  });

  it("reports authenticated when the claims carry a subject", async () => {
    stubClaims({ data: { claims: { sub: "u1" } }, error: null });

    expect(await refreshAuthSession(env, { getAll: () => [], setAll: vi.fn() })).toEqual({ authenticated: true });
  });

  it("reports unauthenticated when there are no claims, an error, or no subject", async () => {
    for (const result of [
      { data: null, error: { message: "no session" } },
      { data: { claims: {} }, error: null },
    ]) {
      stubClaims(result);

      expect(await refreshAuthSession(env, { getAll: () => [], setAll: vi.fn() })).toEqual({ authenticated: false });
    }
  });

  it("forwards refreshed cookies and cache headers to the caller (S-AS-11)", async () => {
    stubClaims({ data: { claims: { sub: "u1" } }, error: null }, true);
    const setAll = vi.fn();

    await refreshAuthSession(env, { getAll: () => [], setAll });

    expect(setAll).toHaveBeenCalledWith([{ name: "sb-token", value: "new", options: { httpOnly: true } }], {
      "Cache-Control": "no-store",
    });
  });
});
