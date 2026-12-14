import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { SubstitutionBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SubstitutionBar";
import type { MatchWarning } from "@/domain/match";

const reentry: MatchWarning = { code: "reentry", eventId: "x" };
const limit: MatchWarning = { code: "max-substitutions", eventId: "x", max: 3, count: 4 };
const base = { outName: "Marta", inName: "Lola", warnings: [], disabled: false } as const;

describe("SubstitutionBar", () => {
  test("renders nothing while no player is selected", () => {
    const { container } = render(<SubstitutionBar {...base} outName={null} inName={null} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  test.each([
    ["Marta", null, "Elige ahora a un jugador del banquillo."],
    [null, "Lola", "Elige ahora a un jugador del campo."],
  ])("a half-made choice (%s, %s) says what is missing and can be cancelled", (outName, inName, hint) => {
    const onCancel = vi.fn();
    render(<SubstitutionBar {...base} outName={outName} inName={inName} onConfirm={vi.fn()} onCancel={onCancel} />);
    expect(screen.getByText(hint)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cambio" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("a full pair names who leaves and who comes in, and «Cambio» confirms (S4.8)", () => {
    const onConfirm = vi.fn();
    render(<SubstitutionBar {...base} onConfirm={onConfirm} onCancel={vi.fn()} />);
    const bar = screen.getByRole("group", { name: "Confirmar el cambio" });
    expect(bar).toHaveTextContent("Sale Marta");
    expect(bar).toHaveTextContent("Entra Lola");
    fireEvent.click(within(bar).getByRole("button", { name: "Cambio" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("«Cambio» takes the focus so Enter or Space confirms from the keyboard (S4.10)", () => {
    render(<SubstitutionBar {...base} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Cambio" })).toHaveFocus();
  });

  test("would-be warnings are shown in Spanish and never block the confirmation (S4.11, D-10)", () => {
    const onConfirm = vi.fn();
    render(<SubstitutionBar {...base} warnings={[reentry, limit]} onConfirm={onConfirm} onCancel={vi.fn()} />);
    const list = screen.getByRole("status");
    expect(list).toHaveTextContent("Este jugador ya había salido y vuelve a entrar; el formato no lo prevé.");
    expect(list).toHaveTextContent("Se superó el límite de cambios: 4 de 3 permitidos.");
    const confirm = screen.getByRole("button", { name: "Cambio" });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("without warnings there is no warning list", () => {
    render(<SubstitutionBar {...base} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("while a failed save is pending «Cambio» is disabled", () => {
    const onConfirm = vi.fn();
    render(<SubstitutionBar {...base} disabled onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("SubstitutionBar «when» line", () => {
  test("a late substitution names its period and minute", () => {
    render(<SubstitutionBar {...base} when="Periodo 1, minuto 11" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText("Periodo 1, minuto 11")).toBeInTheDocument();
  });

  test("a live substitution has no «when» line", () => {
    render(<SubstitutionBar {...base} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByText(/minuto/)).not.toBeInTheDocument();
  });

  test("the focus can stay where the coach is typing", () => {
    render(<SubstitutionBar {...base} focusOnReady={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Cambio" })).not.toHaveFocus();
  });
});
