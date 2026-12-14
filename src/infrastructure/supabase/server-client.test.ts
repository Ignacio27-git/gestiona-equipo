import { beforeEach, describe, expect, it, vi } from "vitest";

const { createServerClient } = vi.hoisted(() => ({ createServerClient: vi.fn(() => ({})) }));
vi.mock("@supabase/ssr", () => ({ createServerClient }));

import { createSessionClient, toSupabaseCookies } from "@/infrastructure/supabase/server-client";

describe("toSupabaseCookies", () => {
  it("reads every cookie from the store", () => {
    const store = { getAll: () => [{ name: "a", value: "1" }], set: vi.fn() };

    expect(toSupabaseCookies(store).getAll()).toEqual([{ name: "a", value: "1" }]);
  });

  it("writes each refreshed cookie with its options", () => {
    const set = vi.fn();
    const store = { getAll: () => [], set };

    toSupabaseCookies(store).setAll([
      { name: "a", value: "1", options: { path: "/", httpOnly: true } },
      { name: "b", value: "", options: { maxAge: 0 } },
    ]);

    expect(set).toHaveBeenCalledTimes(2);
    expect(set).toHaveBeenNthCalledWith(1, "a", "1", { path: "/", httpOnly: true });
    expect(set).toHaveBeenNthCalledWith(2, "b", "", { maxAge: 0 });
  });

  it("ignores a store that cannot write (Server Components), leaving refresh to the proxy", () => {
    const store = {
      getAll: () => [],
      set: () => {
        throw new Error("Cookies can only be modified in a Server Action or Route Handler");
      },
    };

    expect(() => toSupabaseCookies(store).setAll([{ name: "a", value: "1", options: {} }])).not.toThrow();
  });
});

describe("createSessionClient", () => {
  beforeEach(() => createServerClient.mockClear());

  it("builds the client from the env with HttpOnly session cookies backed by the store", () => {
    const store = { getAll: () => [{ name: "a", value: "1" }], set: vi.fn() };

    createSessionClient({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" }, store);

    expect(createServerClient).toHaveBeenCalledWith("http://127.0.0.1:54321", "pk-test", {
      cookies: expect.any(Object),
      cookieOptions: expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
    });
    const options = (createServerClient.mock.calls[0] as unknown as [string, string, { cookies: { getAll(): unknown } }])[2];
    expect(options.cookies.getAll()).toEqual([{ name: "a", value: "1" }]);
  });
});
