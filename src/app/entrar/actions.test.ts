// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInWithPassword, signOutCurrentUser, redirect } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOutCurrentUser: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ signInWithPassword, signOutCurrentUser }));
vi.mock("next/navigation", () => ({ redirect }));

import { loginAction, logoutAction } from "@/app/entrar/actions";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("loginAction", () => {
  beforeEach(() => {
    signInWithPassword.mockReset();
    signOutCurrentUser.mockReset();
    redirect.mockClear();
  });

  it("signs in with the submitted credentials and goes to my teams (S-AS-2)", async () => {
    signInWithPassword.mockResolvedValue({ ok: true, value: undefined });

    await expect(loginAction({ error: null }, form({ email: "a@b.test", password: "0123456789" }))).rejects.toThrow(
      "NEXT_REDIRECT:/equipos",
    );
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "a@b.test", password: "0123456789" });
  });

  it("goes back to the page the visitor asked for when next is a safe path", async () => {
    signInWithPassword.mockResolvedValue({ ok: true, value: undefined });

    await expect(
      loginAction({ error: null }, form({ email: "a@b.test", password: "0123456789", next: "/admin/equipos" })),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/equipos");
  });

  it("never redirects off this origin, whatever next says", async () => {
    signInWithPassword.mockResolvedValue({ ok: true, value: undefined });

    for (const next of ["//evil.example", "https://evil.example", "/\\evil.example"]) {
      redirect.mockClear();
      await expect(
        loginAction({ error: null }, form({ email: "a@b.test", password: "0123456789", next })),
      ).rejects.toThrow("NEXT_REDIRECT:/equipos");
    }
  });

  it("returns one generic error and does not redirect when sign-in fails (S-AS-3)", async () => {
    signInWithPassword.mockResolvedValue({ ok: false, error: "invalid-credentials" });

    const state = await loginAction({ error: null }, form({ email: "nobody@b.test", password: "wrong-password" }));

    expect(state).toEqual({ error: "Correo o contraseña incorrectos.", email: "nobody@b.test" });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("logoutAction", () => {
  it("ends the session and goes to login (S-AS-7)", async () => {
    signOutCurrentUser.mockResolvedValue(undefined);

    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT:/entrar");
    expect(signOutCurrentUser).toHaveBeenCalledTimes(1);
  });
});
