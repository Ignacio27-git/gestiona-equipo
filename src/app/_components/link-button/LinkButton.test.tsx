import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LinkButton } from "@/app/_components/link-button/LinkButton";

describe("LinkButton", () => {
  it("is a real link that looks like an action button", () => {
    render(<LinkButton href="/admin/equipos/nuevo" tone="primary" label="Nuevo equipo" />);

    const link = screen.getByRole("link", { name: "Nuevo equipo" });
    expect(link).toHaveAttribute("href", "/admin/equipos/nuevo");
    expect(link).toHaveAttribute("data-tone", "primary");
  });

  it("marks the current page for assistive technology", () => {
    render(
      <>
        <LinkButton href="/admin/equipos" tone="outline" label="Equipos" current />
        <LinkButton href="/admin/entrenadores" tone="outline" label="Entrenadores" />
      </>,
    );

    expect(screen.getByRole("link", { name: "Equipos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Entrenadores" })).not.toHaveAttribute("aria-current");
  });
});
