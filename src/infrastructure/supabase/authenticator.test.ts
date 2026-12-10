import { describe, expect, it } from "vitest";

import { createAuthenticator, type AuthenticatorClient } from "@/infrastructure/supabase/authenticator";

function client(signIn: { error: { status?: number; code?: string } | null }) {
  const calls: { signIn: { email: string; password: string }[]; signOut: unknown[] } = { signIn: [], signOut: [] };
  const fake: AuthenticatorClient = {
    auth: {
      signInWithPassword: async (credentials) => {
        calls.signIn.push(credentials);
        return signIn;
      },
      signOut: async (options) => {
        calls.signOut.push(options);
        return { error: null };
      },
    },
  };
  return { fake, calls };
}

describe("createAuthenticator.signIn", () => {
  it("succeeds when Supabase accepts the credentials", async () => {
    const { fake, calls } = client({ error: null });

    expect(await createAuthenticator(fake).signIn("a@b.test", "0123456789")).toEqual({ ok: true, value: undefined });
    expect(calls.signIn).toEqual([{ email: "a@b.test", password: "0123456789" }]);
  });

  it("maps wrong credentials, banned users and other client errors to the same generic error", async () => {
    for (const error of [
      { status: 400, code: "invalid_credentials" },
      { status: 400, code: "user_banned" },
      { status: 403, code: "user_banned" },
      { status: 429, code: "over_request_rate_limit" },
    ]) {
      const { fake } = client({ error });

      expect(await createAuthenticator(fake).signIn("a@b.test", "x")).toEqual({
        ok: false,
        error: "invalid-credentials",
      });
    }
  });

  it("throws on server or network failures instead of pretending the credentials were wrong", async () => {
    await expect(createAuthenticator(client({ error: { status: 500 } }).fake).signIn("a@b.test", "x")).rejects.toThrow(
      "Auth service unavailable",
    );
    await expect(createAuthenticator(client({ error: {} }).fake).signIn("a@b.test", "x")).rejects.toThrow(
      "Auth service unavailable",
    );
  });
});

describe("createAuthenticator.signOut", () => {
  it("ends only this device's session", async () => {
    const { fake, calls } = client({ error: null });

    await createAuthenticator(fake).signOut();

    expect(calls.signOut).toEqual([{ scope: "local" }]);
  });
});
