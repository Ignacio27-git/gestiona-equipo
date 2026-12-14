import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { LateSubstitutionForm } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/LateSubstitutionForm";
import { EMPTY_LATE_SUBSTITUTION } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/late-substitution-draft";
import type { MatchWarning } from "@/domain/match";

const players = [
  { id: "a", name: "Marta" },
  { id: "b", name: "Lola" },
  { id: "c", name: "Sara" },
];
const full = { out: "a", in: "b", period: 2, minute: "11" };
const base = { players, periods: 2, state: EMPTY_LATE_SUBSTITUTION, warnings: [] as MatchWarning[], disabled: false };

function setup(props: Partial<Parameters<typeof LateSubstitutionForm>[0]> = {}) {
  const onChange = vi.fn();
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<LateSubstitutionForm {...base} onChange={onChange} onConfirm={onConfirm} onCancel={onCancel} {...props} />);
  return { onChange, onConfirm, onCancel };
}

describe("LateSubstitutionForm", () => {
  test("is a labelled group with who goes out, who comes in, period and minute", () => {
    setup();
    expect(screen.getByRole("group", { name: "Añadir cambio olvidado" })).toBeInTheDocument();
    for (const label of ["Sale", "Entra", "Periodo", "Minuto"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
  });

  test("the player selects list only the called-up players", () => {
    setup();
    const options = within(screen.getByLabelText("Sale")).getAllByRole("option").map((option) => option.textContent);
    expect(options).toEqual(["Elige un jugador", "Marta", "Lola", "Sara"]);
  });

  test("the period select is limited to the periods of the format", () => {
    setup({ periods: 2 });
    const options = within(screen.getByLabelText("Periodo")).getAllByRole("option").map((option) => option.textContent);
    expect(options).toEqual(["Periodo 1", "Periodo 2"]);
  });

  test("a four-period format offers four periods", () => {
    setup({ periods: 4 });
    expect(within(screen.getByLabelText("Periodo")).getAllByRole("option")).toHaveLength(4);
  });

  test("edits go out as draft actions", () => {
    const { onChange } = setup();
    fireEvent.change(screen.getByLabelText("Sale"), { target: { value: "a" } });
    fireEvent.change(screen.getByLabelText("Entra"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Periodo"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "11" } });
    expect(onChange.mock.calls.map(([action]) => action)).toEqual([
      { type: "out", playerId: "a" },
      { type: "in", playerId: null },
      { type: "period", period: 2 },
      { type: "minute", text: "11" },
    ]);
  });

  test("while the draft is incomplete there is no «Cambio» and cancel still works", () => {
    const { onCancel } = setup({ state: { ...full, minute: "" } });
    expect(screen.queryByRole("button", { name: "Cambio" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("a complete draft shows the confirm bar with the placement and «Cambio» confirms", () => {
    const { onConfirm } = setup({ state: full });
    const bar = screen.getByRole("group", { name: "Confirmar el cambio" });
    expect(bar).toHaveTextContent("Sale Marta");
    expect(bar).toHaveTextContent("Entra Lola");
    expect(bar).toHaveTextContent("Periodo 2, minuto 11");
    fireEvent.click(within(bar).getByRole("button", { name: "Cambio" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("typing the minute does not steal the focus into the confirm button", () => {
    setup({ state: full });
    expect(screen.getByRole("button", { name: "Cambio" })).not.toHaveFocus();
  });

  test("warnings are previewed and never disable the confirmation (MC7)", () => {
    const warning: MatchWarning = { code: "late-substitution-clamped", eventId: "x", period: 2, minute: 11, playedSeconds: 300 };
    const { onConfirm } = setup({ state: full, warnings: [warning] });
    expect(screen.getByRole("status")).toHaveTextContent("posterior al final de lo jugado");
    const confirm = screen.getByRole("button", { name: "Cambio" });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("the same player in and out is not ready, so there is no confirm bar", () => {
    setup({ state: { ...full, in: "a" } });
    expect(screen.queryByRole("button", { name: "Cambio" })).not.toBeInTheDocument();
  });

  test("blocked saves disable the confirmation", () => {
    const { onConfirm } = setup({ state: full, disabled: true });
    fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
