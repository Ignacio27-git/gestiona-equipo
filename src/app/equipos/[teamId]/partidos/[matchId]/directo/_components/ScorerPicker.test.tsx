import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { ScorerPicker } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/ScorerPicker";

const p = (id: string, name: string, number: number | null = null) => ({ id, name, number });
const base = {
  pitch: [p("a", "Marta", 7), p("b", "Lola")],
  bench: [p("c", "Sara")],
  guests: [p("g", "Invitada")],
  onPick: vi.fn(),
  onOwnGoal: vi.fn(),
  onCancel: vi.fn(),
};

describe("ScorerPicker", () => {
  test("names the choice and lists the groups in order: field, bench, guests, then the rival's own goal", () => {
    render(<ScorerPicker {...base} />);
    const picker = screen.getByRole("group", { name: "¿Quién ha marcado?" });
    const headings = within(picker)
      .getAllByRole("group")
      .map((group) => group.getAttribute("aria-label"));
    expect(headings).toEqual(["En el campo", "Banquillo", "Invitados", "En propia puerta del rival"]);
  });

  test("players keep their order inside each group and show the shirt number", () => {
    render(<ScorerPicker {...base} />);
    const field = screen.getByRole("group", { name: "En el campo" });
    expect(within(field).getAllByRole("button").map((button) => button.textContent)).toEqual(["7 · Marta", "Lola"]);
  });

  test("empty groups are not rendered (no invented guests, MG5.1)", () => {
    render(<ScorerPicker {...base} bench={[]} guests={[]} />);
    expect(screen.queryByRole("group", { name: "Banquillo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Invitados" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "En el campo" })).toBeInTheDocument();
  });

  test("the first option takes the focus on open", () => {
    render(<ScorerPicker {...base} />);
    expect(screen.getByRole("button", { name: "7 · Marta" })).toHaveFocus();
  });

  test("without field players the first available option takes the focus", () => {
    render(<ScorerPicker {...base} pitch={[]} />);
    expect(screen.getByRole("button", { name: "Sara" })).toHaveFocus();
  });

  test("one tap picks a player; bench players and guests are pickable too", () => {
    const onPick = vi.fn();
    render(<ScorerPicker {...base} onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "Sara" }));
    fireEvent.click(screen.getByRole("button", { name: "Invitada" }));
    expect(onPick.mock.calls).toEqual([["c"], ["g"]]);
  });

  test("the rival's own goal has its own option", () => {
    const onOwnGoal = vi.fn();
    render(<ScorerPicker {...base} onOwnGoal={onOwnGoal} />);
    fireEvent.click(within(screen.getByRole("group", { name: "En propia puerta del rival" })).getByRole("button"));
    expect(onOwnGoal).toHaveBeenCalledTimes(1);
  });

  test("cancel closes without picking", () => {
    const onCancel = vi.fn();
    const onPick = vi.fn();
    render(<ScorerPicker {...base} onCancel={onCancel} onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
  });

  test("a selected option says so without relying on colour", () => {
    render(<ScorerPicker {...base} selected="c" />);
    expect(screen.getByRole("button", { name: "Sara" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Marta/ })).toHaveAttribute("aria-pressed", "false");
  });

  test("without cancel and focus (inside a form) it renders no cancel and keeps the focus", () => {
    render(<ScorerPicker {...base} onCancel={undefined} autoFocus={false} />);
    expect(screen.queryByRole("button", { name: "Cancelar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "7 · Marta" })).not.toHaveFocus();
  });
});
