import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/actions", () => ({ saveFormatAction: vi.fn() }));

import { FormatForm, FORMAT_NOTE } from "@/app/equipos/[teamId]/_components/FormatForm";
import type { TeamDetails } from "@/application/team/ports";

const FORMAT: TeamDetails["format"] = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 30,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 5 } },
};

describe("FormatForm", () => {
  it("shows the stored name, numbers and rules", () => {
    const { container } = render(<FormatForm team={{ id: "t1", name: "Benjamín A", format: FORMAT }} />);

    expect(screen.getByLabelText("Nombre del equipo")).toHaveValue("Benjamín A");
    expect(screen.getByLabelText("Jugadores en el campo")).toHaveValue("7");
    expect(screen.getByLabelText("Periodos")).toHaveValue("2");
    expect(screen.getByLabelText("Minutos por periodo")).toHaveValue("30");
    expect(screen.getByRole("switch", { name: "Se puede volver a entrar" })).toBeChecked();
    expect(screen.getByLabelText("Limitado")).toBeChecked();
    expect(screen.getByLabelText("Máximo de cambios")).toHaveValue("5");
    expect(container.querySelector('input[name="teamId"]')).toHaveValue("t1");
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveAttribute("type", "submit");
  });

  it("round-trips the other two substitution states of D-10", () => {
    const { unmount } = render(
      <FormatForm
        team={{ id: "t1", name: "A", format: { ...FORMAT, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" } } } }}
      />,
    );
    expect(screen.getByLabelText("Sin límite")).toBeChecked();
    expect(screen.getByRole("switch", { name: "Se puede volver a entrar" })).not.toBeChecked();
    expect(screen.getByLabelText("Máximo de cambios")).toHaveValue("");
    unmount();

    render(
      <FormatForm
        team={{ id: "t1", name: "A", format: { ...FORMAT, substitutions: { reentry: true, maxSubstitutions: { kind: "unset" } } } }}
      />,
    );
    expect(screen.getByLabelText("Sin decidir")).toBeChecked();
  });

  it("states that existing matches keep their format, verbatim (S-TFS-5)", () => {
    render(<FormatForm team={{ id: "t1", name: "A", format: FORMAT }} />);

    expect(FORMAT_NOTE).toBe("Los partidos ya creados conservan el formato con el que se crearon.");
    expect(screen.getByText("Los partidos ya creados conservan el formato con el que se crearon.")).toBeInTheDocument();
  });
});
