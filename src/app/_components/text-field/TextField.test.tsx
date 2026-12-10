import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { TextField } from "@/app/_components/text-field/TextField";

describe("TextField", () => {
  test("labels the input so it is reachable by its visible name", () => {
    render(<TextField label="Correo" name="email" type="email" autoComplete="username" required />);

    const input = screen.getByLabelText("Correo");
    expect(input).toHaveAttribute("name", "email");
    expect(input).toHaveAttribute("type", "email");
    expect(input).toHaveAttribute("autocomplete", "username");
    expect(input).toBeRequired();
  });

  test("defaults to an optional text input and keeps labels of two fields apart", () => {
    render(
      <>
        <TextField label="Nombre" name="name" />
        <TextField label="Contraseña" name="password" type="password" />
      </>,
    );

    expect(screen.getByLabelText("Nombre")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Nombre")).not.toBeRequired();
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "password");
  });
});
