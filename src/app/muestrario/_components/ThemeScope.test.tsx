import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { ThemeScope } from "@/app/muestrario/_components/ThemeScope";

describe("ThemeScope", () => {
  test("auto leaves the wrapper without a data-theme so the OS scheme applies", () => {
    render(<ThemeScope initial="auto">contenido</ThemeScope>);
    expect(screen.getByTestId("theme-scope")).not.toHaveAttribute("data-theme");
  });

  test("a forced initial theme sets the wrapper attribute", () => {
    render(<ThemeScope initial="dark">contenido</ThemeScope>);
    expect(screen.getByTestId("theme-scope")).toHaveAttribute("data-theme", "dark");
  });

  test("the toggle cycles auto, light, dark and back to auto removing the attribute", () => {
    render(<ThemeScope initial="auto">contenido</ThemeScope>);
    const scope = screen.getByTestId("theme-scope");
    const toggle = screen.getByRole("button", { name: /Tema/ });

    expect(toggle).toHaveTextContent("Tema: automático");
    fireEvent.click(toggle);
    expect(scope).toHaveAttribute("data-theme", "light");
    expect(toggle).toHaveTextContent("Tema: claro");
    fireEvent.click(toggle);
    expect(scope).toHaveAttribute("data-theme", "dark");
    expect(toggle).toHaveTextContent("Tema: oscuro");
    fireEvent.click(toggle);
    expect(scope).not.toHaveAttribute("data-theme");
  });

  test("renders its children", () => {
    render(<ThemeScope initial="auto">contenido</ThemeScope>);
    expect(screen.getByText("contenido")).toBeInTheDocument();
  });
});
