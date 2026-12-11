import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { PeriodControls } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/PeriodControls";

const handlers = () => ({ onStart: vi.fn(), onEnd: vi.fn(), onUndo: vi.fn() });
const base = { next: "play", period: 1, periods: 2, canUndo: false, disabled: false } as const;

describe("PeriodControls", () => {
  test("before kickoff it offers to start the match", () => {
    const h = handlers();
    render(<PeriodControls {...base} {...h} next="start" period={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Empezar partido" }));
    expect(h.onStart).toHaveBeenCalledTimes(1);
  });

  test("between periods it offers to start the next one", () => {
    const h = handlers();
    render(<PeriodControls {...base} {...h} next="start" period={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Empezar periodo 2" }));
    expect(h.onStart).toHaveBeenCalledTimes(1);
  });

  test("ending the period asks for confirmation first and cancelling appends nothing (S4.4)", () => {
    const h = handlers();
    render(<PeriodControls {...base} {...h} />);
    fireEvent.click(screen.getByRole("button", { name: "Terminar periodo" }));
    expect(h.onEnd).not.toHaveBeenCalled();
    const confirm = screen.getByRole("group", { name: "Confirmar el final del periodo" });
    expect(confirm).toHaveTextContent("¿Terminar el periodo 1?");

    fireEvent.click(screen.getByRole("button", { name: "No, seguir" }));
    expect(h.onEnd).not.toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: "Confirmar el final del periodo" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Terminar periodo" })).toBeInTheDocument();
  });

  test("confirming ends the period once and closes the question", () => {
    const h = handlers();
    render(<PeriodControls {...base} {...h} />);
    fireEvent.click(screen.getByRole("button", { name: "Terminar periodo" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, terminar" }));
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("group", { name: "Confirmar el final del periodo" })).not.toBeInTheDocument();
  });

  test("the safe answer takes the focus when the question opens", () => {
    render(<PeriodControls {...base} {...handlers()} />);
    fireEvent.click(screen.getByRole("button", { name: "Terminar periodo" }));
    expect(screen.getByRole("button", { name: "No, seguir" })).toHaveFocus();
  });

  test("once the last period is over the match is finished and nothing else is offered", () => {
    render(<PeriodControls {...base} {...handlers()} next="ended" period={2} />);
    expect(screen.getByText("Partido terminado")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("an undoable period end shows a persistent «Deshacer» (S4.5)", () => {
    const h = handlers();
    render(<PeriodControls {...base} {...h} next="start" period={1} canUndo />);
    expect(screen.getByRole("status")).toHaveTextContent("Periodo 1 terminado.");
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(h.onUndo).toHaveBeenCalledTimes(1);
  });

  test("the final period end can be undone too, while the match shows as finished", () => {
    render(<PeriodControls {...base} {...handlers()} next="ended" period={2} canUndo />);
    expect(screen.getByRole("status")).toHaveTextContent("Periodo 2 terminado.");
    expect(screen.getByRole("button", { name: "Deshacer" })).toBeInTheDocument();
  });

  test("without an undoable end there is no «Deshacer»", () => {
    render(<PeriodControls {...base} {...handlers()} next="start" period={1} />);
    expect(screen.queryByRole("button", { name: "Deshacer" })).not.toBeInTheDocument();
  });

  test("disabled controls do nothing while a failed save is pending", () => {
    const h = handlers();
    render(<PeriodControls {...base} {...h} next="start" period={1} canUndo disabled />);
    fireEvent.click(screen.getByRole("button", { name: "Empezar periodo 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(h.onStart).not.toHaveBeenCalled();
    expect(h.onUndo).not.toHaveBeenCalled();
  });
});
