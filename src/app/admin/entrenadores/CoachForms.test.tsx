import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createCoachAction, resetPasswordAction } = vi.hoisted(() => ({
  createCoachAction: vi.fn(),
  resetPasswordAction: vi.fn(),
}));
vi.mock("@/app/admin/entrenadores/actions", () => ({ createCoachAction, resetPasswordAction }));

import { CreateCoachForm } from "@/app/admin/entrenadores/nuevo/CreateCoachForm";
import { ResetPasswordForm } from "@/app/admin/entrenadores/[userId]/ResetPasswordForm";

describe("CreateCoachForm", () => {
  beforeEach(() => createCoachAction.mockReset());

  it("asks for name, email and an initial password, with autofill hints that do not save the admin's own login", () => {
    render(<CreateCoachForm />);

    expect(screen.getByLabelText("Nombre")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Correo")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Contraseña inicial (mínimo 10 caracteres)")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Contraseña inicial (mínimo 10 caracteres)")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Crear entrenador" })).toHaveAttribute("type", "submit");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the action's error and keeps name and email but not the password", async () => {
    createCoachAction.mockResolvedValue({
      error: "La contraseña debe tener al menos 10 caracteres.",
      values: { email: "ana@club.test", displayName: "Ana" },
    });
    render(<CreateCoachForm />);

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "ana@club.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña inicial (mínimo 10 caracteres)"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear entrenador" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("La contraseña debe tener al menos 10 caracteres.");
    await waitFor(() => expect(screen.getByLabelText("Nombre")).toHaveValue("Ana"));
    expect(screen.getByLabelText("Correo")).toHaveValue("ana@club.test");
    expect(screen.getByLabelText("Contraseña inicial (mínimo 10 caracteres)")).toHaveValue("");
  });
});

describe("ResetPasswordForm", () => {
  beforeEach(() => resetPasswordAction.mockReset());

  it("carries the coach id and asks for a new password", () => {
    const { container } = render(<ResetPasswordForm userId="11111111-1111-1111-1111-111111111111" />);

    expect(container.querySelector('input[name="userId"]')).toHaveValue("11111111-1111-1111-1111-111111111111");
    expect(screen.getByLabelText("Nueva contraseña (mínimo 10 caracteres)")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByRole("button", { name: "Cambiar contraseña" })).toHaveAttribute("type", "submit");
  });

  it("confirms with a status message after success and with an alert after a refusal", async () => {
    resetPasswordAction.mockResolvedValueOnce({ error: null, notice: "Contraseña cambiada." });
    render(<ResetPasswordForm userId="11111111-1111-1111-1111-111111111111" />);

    fireEvent.change(screen.getByLabelText("Nueva contraseña (mínimo 10 caracteres)"), { target: { value: "another-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Contraseña cambiada.");
    expect(screen.queryByRole("alert")).toBeNull();

    resetPasswordAction.mockResolvedValueOnce({ error: "La contraseña debe tener al menos 10 caracteres." });
    fireEvent.change(screen.getByLabelText("Nueva contraseña (mínimo 10 caracteres)"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("al menos 10 caracteres");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
