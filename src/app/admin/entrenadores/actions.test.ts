// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({
  createCoachAccount: vi.fn(),
  resetCoachAccountPassword: vi.fn(),
  deactivateCoachAccount: vi.fn(),
  reactivateCoachAccount: vi.fn(),
}));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import {
  createCoachAction,
  deactivateCoachAction,
  reactivateCoachAction,
  resetPasswordAction,
} from "@/app/admin/entrenadores/actions";

const USER = "11111111-1111-1111-1111-111111111111";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("coach actions", () => {
  beforeEach(() => {
    Object.values(composition).forEach((fn) => fn.mockReset());
    redirect.mockClear();
  });

  it("creates a coach from the form and goes back to the list with a notice", async () => {
    composition.createCoachAccount.mockResolvedValue({ ok: true, value: { userId: USER } });

    await expect(
      createCoachAction({ error: null }, form({ email: "a@club.test", displayName: "Ana", password: "0123456789" })),
    ).rejects.toThrow("NEXT_REDIRECT:/admin/entrenadores?aviso=creado");
    expect(composition.createCoachAccount).toHaveBeenCalledWith({
      email: "a@club.test",
      displayName: "Ana",
      password: "0123456789",
    });
  });

  it("explains what is wrong, keeps what was typed and never echoes the password", async () => {
    composition.createCoachAccount.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "password", code: "too-short", min: 10 }] },
    });

    const state = await createCoachAction(
      { error: null },
      form({ email: "a@club.test", displayName: "Ana", password: "short" }),
    );

    expect(state).toEqual({
      error: "La contraseña debe tener al menos 10 caracteres.",
      values: { email: "a@club.test", displayName: "Ana" },
    });
    expect(JSON.stringify(state)).not.toContain("short");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("shows a generic message when the backend is unavailable", async () => {
    composition.createCoachAccount.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });

    const state = await createCoachAction({ error: null }, form({ email: "a@club.test", displayName: "Ana", password: "0123456789" }));

    expect(state.error).toBe("No se ha podido completar la operación. Inténtalo de nuevo.");
  });

  it("resets a password and confirms without repeating it", async () => {
    composition.resetCoachAccountPassword.mockResolvedValue({ ok: true, value: undefined });

    const state = await resetPasswordAction({ error: null }, form({ userId: USER, password: "another-password" }));

    expect(composition.resetCoachAccountPassword).toHaveBeenCalledWith({ userId: USER, password: "another-password" });
    expect(state).toEqual({ error: null, notice: "Contraseña cambiada. Las sesiones abiertas de esa cuenta se han cerrado." });
  });

  it("reports a refused password reset", async () => {
    composition.resetCoachAccountPassword.mockResolvedValue({ ok: false, error: { kind: "protected", reason: "admin" } });

    const state = await resetPasswordAction({ error: null }, form({ userId: USER, password: "another-password" }));

    expect(state.error).toBe("Las cuentas de administrador no se pueden cambiar desde aquí.");
    expect(state.notice).toBeUndefined();
  });

  it("deactivates and reactivates, returning to the coach with a notice", async () => {
    composition.deactivateCoachAccount.mockResolvedValue({ ok: true, value: undefined });
    composition.reactivateCoachAccount.mockResolvedValue({ ok: true, value: undefined });

    await expect(deactivateCoachAction(form({ userId: USER }))).rejects.toThrow(
      `NEXT_REDIRECT:/admin/entrenadores/${USER}?aviso=desactivado`,
    );
    await expect(reactivateCoachAction(form({ userId: USER }))).rejects.toThrow(
      `NEXT_REDIRECT:/admin/entrenadores/${USER}?aviso=reactivado`,
    );
    expect(composition.deactivateCoachAccount).toHaveBeenCalledWith({ userId: USER });
  });

  it("returns to the coach with an error code when the use case refuses", async () => {
    composition.deactivateCoachAccount.mockResolvedValue({ ok: false, error: { kind: "protected", reason: "self" } });
    composition.reactivateCoachAccount.mockResolvedValue({ ok: false, error: { kind: "not-found" } });

    await expect(deactivateCoachAction(form({ userId: USER }))).rejects.toThrow(
      `NEXT_REDIRECT:/admin/entrenadores/${USER}?error=propia`,
    );
    await expect(reactivateCoachAction(form({ userId: USER }))).rejects.toThrow(
      `NEXT_REDIRECT:/admin/entrenadores/${USER}?error=no-encontrado`,
    );
  });

  it("never builds a redirect from an id that is not a uuid", async () => {
    composition.deactivateCoachAccount.mockResolvedValue({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "userId", code: "invalid" }] },
    });

    await expect(deactivateCoachAction(form({ userId: "../../evil?x=" }))).rejects.toThrow(
      "NEXT_REDIRECT:/admin/entrenadores?error=no-disponible",
    );
  });
});
