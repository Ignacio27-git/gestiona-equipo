import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/plantilla/actions", () => ({
  movePlayerAction: vi.fn(),
}));

import { SquadRow } from "@/app/equipos/[teamId]/plantilla/_components/SquadRow";

const LUCIA = { id: "p1", name: "Lucía", position: "MID" as const };

function renderRow(props: Partial<Parameters<typeof SquadRow>[0]> = {}) {
  return render(
    <ul>
      <SquadRow teamId="t1" player={LUCIA} number={7} clash={false} reorder={null} {...props} />
    </ul>,
  );
}

describe("SquadRow", () => {
  it("shows the name, the number of the chosen kit and a way to edit the player", () => {
    renderRow();

    const row = screen.getByRole("listitem");
    expect(within(row).getByText("Lucía")).toBeInTheDocument();
    expect(within(row).getByText("7")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Editar a Lucía" })).toHaveAttribute("href", "/equipos/t1/plantilla/p1");
  });

  it("writes the short position label the coach knows, with the full word for screen readers", () => {
    const labels = { GK: "PT", DEF: "DEF", MID: "MED", FWD: "DEL" } as const;
    for (const [position, short] of Object.entries(labels)) {
      const { unmount } = renderRow({ player: { ...LUCIA, position: position as keyof typeof labels } });
      expect(screen.getByText(short)).toBeInTheDocument();
      unmount();
    }
    renderRow({ player: { ...LUCIA, position: "GK" } });
    expect(screen.getByText("Portero")).toBeInTheDocument();
  });

  it("says so, in words, when the player has no position or no number yet", () => {
    renderRow({ player: { id: "p2", name: "Marta" }, number: undefined });

    const row = screen.getByRole("listitem");
    expect(within(row).getByText("Sin dorsal")).toBeInTheDocument();
    expect(within(row).getByText("Sin posición")).toBeInTheDocument();
    expect(within(row).queryByText("PT")).toBeNull();
  });

  it("keeps the number column the same width with or without a number, so the names line up", () => {
    const { unmount } = renderRow();
    const numbered = screen.getByText("7");
    expect(numbered).toHaveClass("w-16", "shrink-0");
    unmount();

    renderRow({ number: undefined });
    const cell = screen.getByText("Sin dorsal").parentElement;
    expect(cell).toHaveClass("w-16", "shrink-0");
  });

  it("warns, never blocks, when another player wears the same number (S-SMU-6)", () => {
    const { unmount } = renderRow({ clash: true });
    expect(screen.getByText("Dorsal repetido")).toBeInTheDocument();
    unmount();

    renderRow({ clash: false });
    expect(screen.queryByText("Dorsal repetido")).toBeNull();
  });

  it("outlines the duplicate-number badge in ink instead of filling it with the needs-minutes marker", () => {
    renderRow({ clash: true });

    const badge = screen.getByText("Dorsal repetido");
    expect(badge).toHaveClass("text-ink", "shadow-[inset_0_0_0_1.5px_var(--ink)]");
    expect(badge.className).not.toMatch(/marker/);
  });

  it("offers Subir and Bajar only in the manual order, each naming the player", () => {
    const { container, unmount } = renderRow({ reorder: { canMoveUp: true, canMoveDown: true } });

    const up = screen.getByRole("button", { name: "Subir a Lucía" });
    const down = screen.getByRole("button", { name: "Bajar a Lucía" });
    expect(up).toBeEnabled();
    expect(down).toBeEnabled();
    expect(up).toHaveAttribute("type", "submit");
    expect(up).toHaveAttribute("name", "direction");
    expect(up).toHaveAttribute("value", "up");
    expect(down).toHaveAttribute("value", "down");
    expect(up.closest("form")).toBe(down.closest("form"));
    expect(container.querySelector('input[name="playerId"]')).toHaveValue("p1");
    expect(container.querySelector('input[name="teamId"]')).toHaveValue("t1");
    unmount();

    renderRow({ reorder: null });
    expect(screen.queryByRole("button", { name: /Subir|Bajar/ })).toBeNull();
  });

  it("disables the move that leads nowhere at either end of the list", () => {
    renderRow({ reorder: { canMoveUp: false, canMoveDown: true } });
    expect(screen.getByRole("button", { name: "Subir a Lucía" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar a Lucía" })).toBeEnabled();
  });
});
