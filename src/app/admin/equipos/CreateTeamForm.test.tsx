import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createTeamAction } = vi.hoisted(() => ({ createTeamAction: vi.fn() }));
vi.mock("@/app/admin/equipos/actions", () => ({ createTeamAction }));

import { CreateTeamForm } from "@/app/admin/equipos/nuevo/CreateTeamForm";

const OPTIONS = [
  { id: "F7", label: "Fútbol 7 · 2 × 30 min" },
  { id: "F8", label: "Fútbol 8 · 2 × 30 min" },
  { id: "F11", label: "Fútbol 11 · 2 × 45 min" },
];

describe("CreateTeamForm", () => {
  beforeEach(() => createTeamAction.mockReset());

  it("asks for a name, the first kit and one of the format presets", () => {
    render(<CreateTeamForm options={OPTIONS} />);

    expect(screen.getByLabelText("Nombre del equipo")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Nombre de la primera equipación")).toBeRequired();
    expect(screen.getByLabelText("Nombre de la primera equipación")).toHaveAttribute("name", "kitName");
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("group", { name: "Formato de partido" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear equipo" })).toHaveAttribute("type", "submit");
  });

  it("submits the chosen preset and keeps the choice after a refusal", async () => {
    createTeamAction.mockResolvedValue({ error: "Escribe el nombre del equipo.", values: { name: "", preset: "F8", kitName: "Home" } });
    render(<CreateTeamForm options={OPTIONS} />);

    fireEvent.change(screen.getByLabelText("Nombre del equipo"), { target: { value: " " } });
    fireEvent.change(screen.getByLabelText("Nombre de la primera equipación"), { target: { value: "Home" } });
    fireEvent.click(screen.getByLabelText("Fútbol 8 · 2 × 30 min"));
    fireEvent.click(screen.getByRole("button", { name: "Crear equipo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Escribe el nombre del equipo.");
    await waitFor(() => expect(createTeamAction).toHaveBeenCalledTimes(1));
    expect((createTeamAction.mock.calls[0]![1] as FormData).get("preset")).toBe("F8");
    expect((createTeamAction.mock.calls[0]![1] as FormData).get("kitName")).toBe("Home");
    await waitFor(() => expect(screen.getByLabelText("Fútbol 8 · 2 × 30 min")).toBeChecked());
    expect(screen.getByLabelText("Nombre de la primera equipación")).toHaveValue("Home");
  });

  it("shows the missing first kit as a refusal and keeps what was typed (S-SMU-7)", async () => {
    createTeamAction.mockResolvedValue({
      error: "Escribe el nombre de la primera equipación.",
      values: { name: "Benjamín A", preset: "F7", kitName: "  " },
    });
    render(<CreateTeamForm options={OPTIONS} />);

    fireEvent.change(screen.getByLabelText("Nombre del equipo"), { target: { value: "Benjamín A" } });
    fireEvent.change(screen.getByLabelText("Nombre de la primera equipación"), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Crear equipo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Escribe el nombre de la primera equipación.");
    await waitFor(() => expect(screen.getByLabelText("Nombre del equipo")).toHaveValue("Benjamín A"));
    expect((createTeamAction.mock.calls[0]![1] as FormData).get("kitName")).toBe("  ");
  });
});
