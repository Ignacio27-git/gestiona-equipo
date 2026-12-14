import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/plantilla/actions", () => ({
  setSortAction: vi.fn(),
}));

import { SortControl } from "@/app/equipos/[teamId]/plantilla/_components/SortControl";

const HOME = { id: "k-home", name: "Home" };
const AWAY = { id: "k-away", name: "Away" };

describe("SortControl", () => {
  it("offers the four orders as buttons and marks the current one", () => {
    render(<SortControl teamId="t1" sort="position" kits={[HOME]} kitId="k-home" />);

    const group = screen.getByRole("group", { name: "Ordenar por" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(["Manual", "Portero primero", "Delantero primero", "Dorsal"]);
    expect(buttons.map((button) => (button as HTMLButtonElement).value)).toEqual(["manual", "posicion", "posicion-desc", "dorsal"]);
    expect(buttons.every((button) => (button as HTMLButtonElement).name === "orden")).toBe(true);
    expect(screen.getByRole("button", { name: "Portero primero" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Manual" })).toHaveAttribute("aria-pressed", "false");
  });

  it("names each group with a visible label", () => {
    render(<SortControl teamId="t1" sort="manual" kits={[HOME, AWAY]} kitId="k-home" />);

    expect(screen.getByText("Ordenar por")).toBeVisible();
    expect(screen.getByText("Ordenar por").tagName).toBe("LEGEND");
    expect(screen.getByText("Dorsales de la equipación")).toBeVisible();
    expect(screen.getByText("Dorsales de la equipación").tagName).toBe("LEGEND");
    expect(screen.getByText("Dorsales de la equipación")).not.toHaveClass("sr-only");
  });

  it("keeps the team and the kit in the form so the choice is remembered for them", () => {
    const { container } = render(<SortControl teamId="t1" sort="manual" kits={[HOME]} kitId="k-home" />);

    expect(container.querySelector('input[name="teamId"]')).toHaveValue("t1");
    expect(container.querySelector('input[name="equipacion"]')).toHaveValue("k-home");
  });

  it("offers the kit whose numbers are shown only when there is more than one", () => {
    const { unmount } = render(<SortControl teamId="t1" sort="number" kits={[HOME]} kitId="k-home" />);
    expect(screen.queryByRole("group", { name: "Dorsales de la equipación" })).toBeNull();
    unmount();

    render(<SortControl teamId="t1" sort="number" kits={[HOME, AWAY]} kitId="k-away" />);
    const kits = screen.getByRole("group", { name: "Dorsales de la equipación" });
    expect(within(kits).getByRole("button", { name: "Away" })).toHaveAttribute("aria-pressed", "true");
    expect(within(kits).getByRole("button", { name: "Home" })).toHaveAttribute("aria-pressed", "false");
    expect((within(kits).getByRole("button", { name: "Home" }) as HTMLButtonElement).value).toBe("k-home");
  });

  it("says nothing about kits when the team has none", () => {
    render(<SortControl teamId="t1" sort="manual" kits={[]} kitId={undefined} />);
    expect(screen.queryByRole("group", { name: "Dorsales de la equipación" })).toBeNull();
    expect(screen.getByRole("button", { name: "Dorsal" })).toBeInTheDocument();
  });
});
