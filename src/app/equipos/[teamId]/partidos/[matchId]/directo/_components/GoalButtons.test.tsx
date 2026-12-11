import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { GoalButtons } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/GoalButtons";

describe("GoalButtons", () => {
  test("«Gol del rival» records with one tap (MG1.1)", () => {
    const onRivalGoal = vi.fn();
    render(<GoalButtons disabled={false} onOurGoal={vi.fn()} onRivalGoal={onRivalGoal} />);
    fireEvent.click(screen.getByRole("button", { name: "Gol del rival" }));
    expect(onRivalGoal).toHaveBeenCalledTimes(1);
  });

  test("«Gol nuestro» only asks for the scorer: it does not record", () => {
    const onOurGoal = vi.fn();
    const onRivalGoal = vi.fn();
    render(<GoalButtons disabled={false} onOurGoal={onOurGoal} onRivalGoal={onRivalGoal} />);
    fireEvent.click(screen.getByRole("button", { name: "Gol nuestro" }));
    expect(onOurGoal).toHaveBeenCalledTimes(1);
    expect(onRivalGoal).not.toHaveBeenCalled();
  });

  test("both buttons are inert while disabled (a failed save is pending)", () => {
    const onOurGoal = vi.fn();
    const onRivalGoal = vi.fn();
    render(<GoalButtons disabled onOurGoal={onOurGoal} onRivalGoal={onRivalGoal} />);
    for (const name of ["Gol nuestro", "Gol del rival"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    expect(onOurGoal).not.toHaveBeenCalled();
    expect(onRivalGoal).not.toHaveBeenCalled();
  });

  test("the buttons are at least 44px tall targets", () => {
    render(<GoalButtons disabled={false} onOurGoal={vi.fn()} onRivalGoal={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Gol nuestro" }).className).toContain("min-h-16");
  });
});
