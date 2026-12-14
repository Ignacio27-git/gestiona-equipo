import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { loginAction } = vi.hoisted(() => ({ loginAction: vi.fn() }));
vi.mock("@/app/entrar/actions", () => ({ loginAction }));

import { LoginForm } from "@/app/entrar/LoginForm";

describe("LoginForm", () => {
  beforeEach(() => loginAction.mockReset());

  it("asks for email and password with the right autofill hints", () => {
    render(<LoginForm next="/equipos" />);

    expect(screen.getByLabelText("Correo")).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("Correo")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Entrar" })).toHaveAttribute("type", "submit");
  });

  it("carries the safe next path in a hidden field", () => {
    const { container } = render(<LoginForm next="/admin/equipos" />);

    expect(container.querySelector('input[name="next"]')).toHaveValue("/admin/equipos");
  });

  it("shows no error at first and the action's generic error as an alert after a failed submit", async () => {
    loginAction.mockResolvedValue({ error: "Correo o contraseña incorrectos.", email: "a@b.test" });
    render(<LoginForm next="/equipos" />);
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "a@b.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "wrong-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Correo o contraseña incorrectos.");
    await waitFor(() => expect(loginAction).toHaveBeenCalledTimes(1));
    const submitted = loginAction.mock.calls[0]![1] as FormData;
    expect(submitted.get("email")).toBe("a@b.test");
    expect(submitted.get("next")).toBe("/equipos");
    // React resets uncontrolled forms after an action: the typed email must survive a failed attempt.
    await waitFor(() => expect(screen.getByLabelText("Correo")).toHaveValue("a@b.test"));
    expect(screen.getByLabelText("Contraseña")).toHaveValue("");
  });
});
