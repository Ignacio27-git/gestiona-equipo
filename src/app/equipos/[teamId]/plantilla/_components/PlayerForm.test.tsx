import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/plantilla/actions", () => ({
  savePlayerAction: vi.fn(),
  archivePlayerAction: vi.fn(),
}));

import { PlayerForm } from "@/app/equipos/[teamId]/plantilla/_components/PlayerForm";

const HOME = { id: "k-home", name: "Home" };
const AWAY = { id: "k-away", name: "Away" };

describe("PlayerForm", () => {
  it("asks for a name, an optional position and one number per active kit", () => {
    render(<PlayerForm teamId="t1" kits={[HOME, AWAY]} />);

    expect(screen.getByLabelText("Nombre")).toBeRequired();
    const position = screen.getByRole("group", { name: "Posición" });
    expect(position).toBeInTheDocument();
    expect(screen.getByLabelText("Sin posición")).toBeChecked();
    for (const label of ["Portero", "Defensa", "Medio", "Delantero"]) {
      expect(screen.getByLabelText(label)).not.toBeChecked();
    }
    expect((screen.getByLabelText("Dorsal · Home") as HTMLInputElement).name).toBe("number-k-home");
    expect((screen.getByLabelText("Dorsal · Away") as HTMLInputElement).name).toBe("number-k-away");
    expect(screen.getByLabelText("Dorsal · Home")).not.toBeRequired();
    expect(screen.getByRole("button", { name: "Añadir jugador" })).toHaveAttribute("type", "submit");
  });

  it("is the edit form of a player: values filled in, id sent, saved as Guardar", () => {
    const { container } = render(
      <PlayerForm
        teamId="t1"
        kits={[HOME, AWAY]}
        player={{ id: "p1", teamId: "t1", name: "Lucía", position: "MID", shirtNumbers: { "k-home": 7 } }}
      />,
    );

    expect(screen.getByLabelText("Nombre")).toHaveValue("Lucía");
    expect(screen.getByLabelText("Medio")).toBeChecked();
    expect(screen.getByLabelText("Sin posición")).not.toBeChecked();
    expect(screen.getByLabelText("Dorsal · Home")).toHaveValue("7");
    expect(screen.getByLabelText("Dorsal · Away")).toHaveValue("");
    expect(container.querySelector('input[name="playerId"]')).toHaveValue("p1");
    expect(container.querySelector('input[name="teamId"]')).toHaveValue("t1");
    expect(screen.getByRole("button", { name: "Guardar jugador" })).toBeInTheDocument();
  });

  it("explains that a repeated number is allowed (D-32)", () => {
    render(<PlayerForm teamId="t1" kits={[HOME]} />);
    expect(screen.getByText("Un dorsal puede repetirse: te avisaremos, pero se guarda igualmente.")).toBeInTheDocument();
  });

  it("has no number fields and asks for the first kit when the team has none (SMU-6)", () => {
    render(<PlayerForm teamId="t1" kits={[]} />);

    expect(screen.queryByLabelText(/Dorsal/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Este equipo todavía no tiene equipaciones" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toBeInTheDocument();
  });

  it("can archive an existing player in one step, and never offers it for a new one", () => {
    const { unmount } = render(
      <PlayerForm teamId="t1" kits={[HOME]} player={{ id: "p1", teamId: "t1", name: "Lucía", shirtNumbers: {} }} />,
    );
    expect(screen.getByRole("button", { name: "Archivar jugador" })).toHaveAttribute("type", "submit");
    expect(screen.getByRole("button", { name: "Archivar jugador" })).toHaveClass("px-3");
    unmount();

    render(<PlayerForm teamId="t1" kits={[HOME]} />);
    expect(screen.queryByRole("button", { name: "Archivar jugador" })).toBeNull();
  });
});
