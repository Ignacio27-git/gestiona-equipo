import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { LateGoalForm } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/LateGoalForm";
import { EMPTY_LATE_GOAL } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/goal-draft";
import type { MatchWarning } from "@/domain/match";

const p = (id: string, name: string) => ({ id, name, number: null });
const groups = { pitch: [p("a", "Marta")], bench: [p("b", "Lola")], guests: [] };
const ours = { ...EMPTY_LATE_GOAL, scorer: "a", period: 1, minute: "12" };
const base = { groups, periods: 2, state: EMPTY_LATE_GOAL, warnings: [] as MatchWarning[], disabled: false };

function setup(props: Partial<Parameters<typeof LateGoalForm>[0]> = {}) {
  const onChange = vi.fn();
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<LateGoalForm {...base} onChange={onChange} onConfirm={onConfirm} onCancel={onCancel} {...props} />);
  return { onChange, onConfirm, onCancel };
}

describe("LateGoalForm", () => {
  test("is a labelled group with the side, the scorer picker, the period and the minute", () => {
    setup();
    const form = screen.getByRole("group", { name: "Añadir gol olvidado" });
    expect(within(form).getByRole("radio", { name: "Gol nuestro" })).toBeChecked();
    expect(within(form).getByRole("radio", { name: "Gol del rival" })).not.toBeChecked();
    expect(within(form).getByRole("group", { name: "¿Quién ha marcado?" })).toBeInTheDocument();
    expect(within(form).getByLabelText("Periodo")).toBeInTheDocument();
    expect(within(form).getByLabelText("Minuto")).toBeInTheDocument();
  });

  test("the period select is limited to the format's periods", () => {
    setup({ periods: 2 });
    expect(within(screen.getByLabelText("Periodo")).getAllByRole("option")).toHaveLength(2);
  });

  test("a rival goal has no scorer picker", () => {
    setup({ state: { ...EMPTY_LATE_GOAL, side: "rival" } });
    expect(screen.queryByRole("group", { name: "¿Quién ha marcado?" })).not.toBeInTheDocument();
  });

  test("edits go out as draft actions", () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole("radio", { name: "Gol del rival" }));
    fireEvent.click(screen.getByRole("button", { name: "Lola" }));
    fireEvent.click(screen.getByRole("button", { name: "Autogol del rival" }));
    fireEvent.change(screen.getByLabelText("Periodo"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "30" } });
    expect(onChange.mock.calls.map(([action]) => action)).toEqual([
      { type: "side", side: "rival" },
      { type: "scorer", playerId: "b" },
      { type: "own-goal" },
      { type: "period", period: 2 },
      { type: "minute", text: "30" },
    ]);
  });

  test("the chosen scorer is marked", () => {
    setup({ state: ours });
    expect(screen.getByRole("button", { name: "Marta" })).toHaveAttribute("aria-pressed", "true");
  });

  test("incomplete: no confirm, cancel still works", () => {
    const { onCancel } = setup({ state: { ...ours, minute: "" } });
    expect(screen.queryByRole("button", { name: "Añadir gol" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("complete: the confirm bar names the goal and the placement and confirms", () => {
    const { onConfirm } = setup({ state: ours });
    const bar = screen.getByRole("group", { name: "Confirmar el gol" });
    expect(bar).toHaveTextContent("Gol de Marta");
    expect(bar).toHaveTextContent("Periodo 1, minuto 12");
    fireEvent.click(within(bar).getByRole("button", { name: "Añadir gol" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("names the rival's own goal and the rival's goal", () => {
    const first = render(<LateGoalForm {...base} state={{ ...ours, scorer: null, ownGoal: true }} onChange={vi.fn()} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Confirmar el gol" })).toHaveTextContent("Gol en propia puerta del rival");
    first.unmount();
    render(<LateGoalForm {...base} state={{ ...EMPTY_LATE_GOAL, side: "rival", minute: "3" }} onChange={vi.fn()} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Confirmar el gol" })).toHaveTextContent("Gol del rival");
  });

  test("scorer-not-on-field is previewed and never blocks (MG7.3)", () => {
    const warning: MatchWarning = { code: "scorer-not-on-field", eventId: "x" };
    const { onConfirm } = setup({ state: ours, warnings: [warning] });
    expect(screen.getByRole("status")).toHaveTextContent("El autor del gol no estaba en el campo.");
    const confirm = screen.getByRole("button", { name: "Añadir gol" });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("a pending failed save disables the confirmation", () => {
    const { onConfirm } = setup({ state: ours, disabled: true });
    fireEvent.click(screen.getByRole("button", { name: "Añadir gol" }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
