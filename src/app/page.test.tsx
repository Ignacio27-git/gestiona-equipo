import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import Home from "@/app/page";

test("home page renders the app name as the level 1 heading", () => {
  render(<Home />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Gestiona Equipo" }),
  ).toBeInTheDocument();
});

test("home page explains the purpose in Spanish", () => {
  render(<Home />);

  expect(
    screen.getByText("Reparte los minutos de tu equipo de forma equilibrada."),
  ).toBeInTheDocument();
});
