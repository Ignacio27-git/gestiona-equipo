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

  test("renders a date and a time input that a phone shows with its native picker", () => {
    render(
      <>
        <TextField label="Fecha" name="date" type="date" required defaultValue="2026-12-20" />
        <TextField label="Hora" name="time" type="time" defaultValue="16:00" />
      </>,
    );

    expect(screen.getByLabelText("Fecha")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("Fecha")).toHaveValue("2026-12-20");
    expect(screen.getByLabelText("Fecha")).toBeRequired();
    expect(screen.getByLabelText("Hora")).toHaveAttribute("type", "time");
    expect(screen.getByLabelText("Hora")).toHaveValue("16:00");
    expect(screen.getByLabelText("Hora")).not.toBeRequired();
  });
});

describe("TextField url type", () => {
  test("renders a url input so a phone offers its link keyboard", () => {
    render(<TextField label="Enlace" name="link" type="url" required defaultValue="https://www.rfaf.es/x" />);

    expect(screen.getByLabelText("Enlace")).toHaveAttribute("type", "url");
    expect(screen.getByLabelText("Enlace")).toHaveValue("https://www.rfaf.es/x");
  });
});
