import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { FormationChangeBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/FormationChangeBar";

describe("FormationChangeBar", () => {
  test("is a named group that names the new formation and offers two buttons (S35)", () => {
    render(<FormationChangeBar formationName="2-3-1" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const bar = screen.getByRole("group", { name: "Confirmar el cambio de formación" });
    expect(bar).toHaveTextContent("Cambiar a 2-3-1");
    expect(within(bar).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Cambiar a 2-3-1" })).toBeInTheDocument();
  });

  test("the confirm button takes the focus so the keyboard finishes without a pointer", () => {
    render(<FormationChangeBar formationName="2-3-1" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Cambiar a 2-3-1" })).toHaveFocus();
  });

  test("confirming and cancelling call their handlers once", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<FormationChangeBar formationName="2-3-1" onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar a 2-3-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("a blocked bar does not confirm, but still cancels", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<FormationChangeBar formationName="2-3-1" disabled onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar a 2-3-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
