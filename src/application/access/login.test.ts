import { describe, expect, it } from "vitest";

import { login, logout } from "@/application/access/login";
import { createInMemoryAccess } from "@/infrastructure/memory/in-memory-access";

const accounts = [
  { userId: "coachA", email: "ana@club.test", password: "correct-horse-1" },
  { userId: "coachD", email: "dani@club.test", password: "correct-horse-2", deactivated: true },
];

describe("login", () => {
  it("signs in with valid credentials and opens a session", async () => {
    const access = createInMemoryAccess({ accounts });

    const result = await login({ authenticator: access.authenticator }, { email: "ana@club.test", password: "correct-horse-1" });

    expect(result).toEqual({ ok: true, value: undefined });
    expect(access.sessionUserId()).toBe("coachA");
  });

  it("normalizes the email before checking", async () => {
    const access = createInMemoryAccess({ accounts });

    const result = await login({ authenticator: access.authenticator }, { email: "  ANA@club.test ", password: "correct-horse-1" });

    expect(result.ok).toBe(true);
  });

  it("returns the same generic error for a wrong password, an unknown email, a deactivated account and empty input", async () => {
    const attempts = [
      { email: "ana@club.test", password: "wrong-password-1" },
      { email: "nobody@club.test", password: "correct-horse-1" },
      { email: "dani@club.test", password: "correct-horse-2" },
      { email: "", password: "" },
    ];

    for (const attempt of attempts) {
      const access = createInMemoryAccess({ accounts });
      const result = await login({ authenticator: access.authenticator }, attempt);

      expect(result).toEqual({ ok: false, error: "invalid-credentials" });
      expect(access.sessionUserId()).toBeNull();
    }
  });

  it("does not call the authenticator for empty credentials", async () => {
    const access = createInMemoryAccess({ accounts });

    await login({ authenticator: access.authenticator }, { email: "", password: "" });

    expect(access.signInCalls()).toBe(0);
  });
});

describe("logout", () => {
  it("ends the session", async () => {
    const access = createInMemoryAccess({ accounts });
    await login({ authenticator: access.authenticator }, { email: "ana@club.test", password: "correct-horse-1" });

    await logout({ authenticator: access.authenticator });

    expect(access.sessionUserId()).toBeNull();
  });
});
