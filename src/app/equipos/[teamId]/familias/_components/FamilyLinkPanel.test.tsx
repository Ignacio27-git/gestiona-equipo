import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FamilyLinkPanel } from "@/app/equipos/[teamId]/familias/_components/FamilyLinkPanel";
import type { FamilyLinkState } from "@/app/equipos/[teamId]/familias/_lib/family-link-state";

const TOKEN = "Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV";
const NONE = { active: false } as const;
const ACTIVE = { active: true, createdLabel: "21 dic 2026", rotatedLabel: null } as const;

const action = vi.fn<(previous: FamilyLinkState, data: FormData) => Promise<FamilyLinkState>>();

const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  action.mockReset();
});

describe("FamilyLinkPanel", () => {
  it("offers only «Crear enlace» when the team has no link", () => {
    render(<FamilyLinkPanel teamId="t1" status={NONE} action={action} />);

    expect(screen.getByRole("button", { name: "Crear enlace" })).toHaveAttribute("type", "submit");
    expect(screen.queryByRole("button", { name: "Regenerar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Desactivar enlace" })).toBeNull();
  });

  it("shows that the link is active with its dates, never the link itself (S-FL-2)", () => {
    const { container } = render(
      <FamilyLinkPanel teamId="t1" status={{ active: true, createdLabel: "21 dic 2026", rotatedLabel: "3 ene 2027" }} action={action} />,
    );

    expect(screen.getByText("Enlace activo")).toBeInTheDocument();
    expect(screen.getByText(/Creado el 21 dic 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Regenerado el 3 ene 2027/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regenerar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desactivar enlace" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Crear enlace" })).toBeNull();
    expect(container.innerHTML).not.toContain("/familias/");
  });

  it("omits the regeneration date when the link was never regenerated", () => {
    render(<FamilyLinkPanel teamId="t1" status={ACTIVE} action={action} />);
    expect(screen.queryByText(/Regenerado el/)).toBeNull();
  });

  it("builds the link from the action state and the page origin, and only then (S-FL-1)", async () => {
    action.mockResolvedValue({ kind: "shown", token: TOKEN });
    render(<FamilyLinkPanel teamId="t1" status={NONE} action={action} />);
    expect(screen.queryByText(new RegExp(TOKEN))).toBeNull();

    await press("Crear enlace");

    expect(action).toHaveBeenCalledTimes(1);
    const sent = action.mock.calls[0]![1];
    expect(sent.get("teamId")).toBe("t1");
    expect(sent.get("intent")).toBe("create");
    expect(sent.get("confirmed")).toBeNull();
    expect(screen.getByLabelText("Enlace para compartir")).toHaveValue(`${window.location.origin}/familias/${TOKEN}`);
    expect(screen.getByText(/no se volverá a mostrar/i)).toBeInTheDocument();
  });

  it("copies the link to the clipboard on request", async () => {
    action.mockResolvedValue({ kind: "shown", token: TOKEN });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<FamilyLinkPanel teamId="t1" status={NONE} action={action} />);
    await press("Crear enlace");

    await press("Copiar enlace");

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/familias/${TOKEN}`);
    expect(screen.getByText("Enlace copiado.")).toBeInTheDocument();
  });

  it("asks for a second step before regenerating and changes nothing on cancel (S-FL-4)", async () => {
    render(<FamilyLinkPanel teamId="t1" status={ACTIVE} action={action} />);

    await press("Regenerar");
    const group = screen.getByRole("group", { name: "Confirmar regeneración" });
    expect(within(group).getByText(/dejará de funcionar/)).toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();

    await act(async () => void fireEvent.click(within(group).getByRole("button", { name: "Cancelar" })));

    expect(screen.queryByRole("group", { name: "Confirmar regeneración" })).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("regenerates with confirmed=yes and shows the new link once", async () => {
    action.mockResolvedValue({ kind: "shown", token: TOKEN });
    render(<FamilyLinkPanel teamId="t1" status={ACTIVE} action={action} />);
    await press("Regenerar");

    await press("Sí, regenerar");

    const sent = action.mock.calls[0]![1];
    expect(sent.get("intent")).toBe("regenerate");
    expect(sent.get("confirmed")).toBe("yes");
    expect(screen.getByLabelText("Enlace para compartir")).toHaveValue(`${window.location.origin}/familias/${TOKEN}`);
    expect(screen.queryByRole("group", { name: "Confirmar regeneración" })).toBeNull();
  });

  it("asks for a second step before deactivating and changes nothing on cancel (S-FL-6)", async () => {
    render(<FamilyLinkPanel teamId="t1" status={ACTIVE} action={action} />);

    await press("Desactivar enlace");
    const group = screen.getByRole("group", { name: "Confirmar desactivación" });
    expect(action).not.toHaveBeenCalled();

    await act(async () => void fireEvent.click(within(group).getByRole("button", { name: "Cancelar" })));

    expect(screen.queryByRole("group", { name: "Confirmar desactivación" })).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("deactivates with confirmed=yes and shows no link", async () => {
    action.mockResolvedValue({ kind: "deactivated" });
    const { container } = render(<FamilyLinkPanel teamId="t1" status={ACTIVE} action={action} />);
    await press("Desactivar enlace");

    await press("Sí, desactivar");

    const sent = action.mock.calls[0]![1];
    expect(sent.get("intent")).toBe("deactivate");
    expect(sent.get("confirmed")).toBe("yes");
    expect(screen.getByRole("status")).toHaveTextContent("Enlace desactivado");
    expect(container.innerHTML).not.toContain("/familias/");
  });

  it("forgets «Enlace copiado.» when a regeneration replaces the copied link", async () => {
    const NEXT = "cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYm";
    action.mockResolvedValueOnce({ kind: "shown", token: TOKEN }).mockResolvedValueOnce({ kind: "shown", token: NEXT });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<FamilyLinkPanel teamId="t1" status={ACTIVE} action={action} />);
    await press("Regenerar");
    await press("Sí, regenerar");
    await press("Copiar enlace");
    expect(screen.getByText("Enlace copiado.")).toBeInTheDocument();

    await press("Regenerar");
    await press("Sí, regenerar");

    expect(screen.getByLabelText("Enlace para compartir")).toHaveValue(`${window.location.origin}/familias/${NEXT}`);
    expect(screen.queryByText("Enlace copiado.")).toBeNull();
  });

  it("does not say the team never had a link right after deactivating it", async () => {
    action.mockResolvedValue({ kind: "deactivated" });
    const { rerender } = render(<FamilyLinkPanel teamId="t1" status={ACTIVE} action={action} />);
    await press("Desactivar enlace");
    await press("Sí, desactivar");

    rerender(<FamilyLinkPanel teamId="t1" status={NONE} action={action} />);

    expect(screen.getByText(/Este equipo no tiene enlace activo\./)).toBeInTheDocument();
    expect(screen.queryByText(/aún no tiene enlace/)).toBeNull();
  });

  it("lists every field the family page shows before creating the link", () => {
    render(<FamilyLinkPanel teamId="t1" status={NONE} action={action} />);

    expect(screen.getByText(/fecha, hora, rival, local o visitante, jornada y competición/)).toBeInTheDocument();
  });

  it("announces a refusal as an alert", async () => {
    action.mockResolvedValue({ kind: "error", message: "No tienes permiso para gestionar el enlace de este equipo." });
    render(<FamilyLinkPanel teamId="t1" status={NONE} action={action} />);

    await press("Crear enlace");

    expect(screen.getByRole("alert")).toHaveTextContent("No tienes permiso");
  });
});
