import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/actions", () => ({
  addKitAction: vi.fn(),
  renameKitAction: vi.fn(),
  archiveKitAction: vi.fn(),
  restoreKitAction: vi.fn(),
}));

import { KitList } from "@/app/equipos/[teamId]/_components/KitList";

const HOME = { id: "k-home", name: "Home" };
const AWAY = { id: "k-away", name: "Away" };

describe("KitList", () => {
  it("lists the active kits, each with a rename form and an archive link", () => {
    render(<KitList teamId="t1" kits={[HOME, AWAY]} archivedKits={[]} />);

    const list = screen.getByRole("list", { name: "Equipaciones" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByLabelText("Renombrar equipación «Home»")).toHaveValue("Home");
    expect(within(items[1]!).getByLabelText("Renombrar equipación «Away»")).toHaveValue("Away");
    expect(within(items[1]!).getByRole("button", { name: "Guardar nombre" })).toHaveAttribute("type", "submit");
    expect(within(items[1]!).getByRole("link", { name: "Archivar" })).toHaveAttribute(
      "href",
      "/equipos/t1?confirmar=archivar&equipacion=k-away",
    );
  });

  it("does not offer to archive the only active kit and says why", () => {
    render(<KitList teamId="t1" kits={[HOME]} archivedKits={[]} />);

    expect(screen.queryByRole("link", { name: "Archivar" })).toBeNull();
    expect(screen.getByText("Es la única equipación activa: no se puede archivar.")).toBeInTheDocument();
  });

  it("asks for confirmation before archiving the chosen kit and can cancel (S-SMU-4)", () => {
    const { container } = render(<KitList teamId="t1" kits={[HOME, AWAY]} archivedKits={[]} confirmKitId="k-away" />);

    const confirmation = screen.getByRole("group", { name: "Confirmar archivo" });
    expect(within(confirmation).getByText("¿Archivar «Away»? Dejará de salir en la plantilla y podrás recuperarla desde Archivados.")).toBeInTheDocument();
    expect(within(confirmation).getByRole("button", { name: "Archivar equipación" })).toHaveAttribute("type", "submit");
    expect(within(confirmation).getByRole("link", { name: "Cancelar" })).toHaveAttribute("href", "/equipos/t1");
    expect(container.querySelectorAll('input[name="kitId"][value="k-away"]').length).toBeGreaterThan(0);
    // Only the chosen kit asks; the other one still offers the plain link.
    expect(screen.getAllByRole("link", { name: "Archivar" })).toHaveLength(1);
  });

  it("ignores a confirmation for a kit that is not active", () => {
    render(<KitList teamId="t1" kits={[HOME, AWAY]} archivedKits={[]} confirmKitId="k-gone" />);

    expect(screen.queryByRole("group", { name: "Confirmar archivo" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Archivar" })).toHaveLength(2);
  });

  it("asks a team without kits to add one and still offers the add form (S-SMU-8)", () => {
    render(<KitList teamId="t1" kits={[]} archivedKits={[]} />);

    expect(screen.getByRole("heading", { name: "Este equipo todavía no tiene equipaciones" })).toBeInTheDocument();
    expect(screen.getByText("Añade la primera para poder asignar dorsales a la plantilla.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Equipaciones" })).toBeNull();
    expect(screen.getByLabelText("Nueva equipación")).toHaveAttribute("name", "name");
    expect(screen.getByRole("button", { name: "Añadir equipación" })).toHaveAttribute("type", "submit");
  });

  it("does not show the legacy prompt when the team has kits", () => {
    render(<KitList teamId="t1" kits={[HOME]} archivedKits={[]} />);

    expect(screen.queryByRole("heading", { name: "Este equipo todavía no tiene equipaciones" })).toBeNull();
    expect(screen.getByLabelText("Nueva equipación")).toBeInTheDocument();
  });

  it("lists the archived kits under Archivados, each with a Recuperar button (SMU-4)", () => {
    const { container } = render(
      <KitList teamId="t1" kits={[HOME]} archivedKits={[{ id: "k-old", name: "Retro" }, { id: "k-3rd", name: "Tercera" }]} />,
    );

    expect(screen.getByRole("heading", { name: "Archivados" })).toBeInTheDocument();
    const archived = screen.getByRole("list", { name: "Equipaciones archivadas" });
    const items = within(archived).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText("Retro")).toBeInTheDocument();
    expect(within(items[1]!).getByText("Tercera")).toBeInTheDocument();
    expect(within(items[1]!).getByRole("button", { name: "Recuperar" })).toHaveAttribute("type", "submit");
    expect(within(items[1]!).getByRole("button", { name: "Recuperar" })).toHaveClass("px-3");
    expect(container.querySelector('input[name="kitId"][value="k-3rd"]')).not.toBeNull();
    expect(container.querySelectorAll('input[name="teamId"][value="t1"]').length).toBeGreaterThan(1);
  });

  it("shows no Archivados section while nothing is archived, and keeps archived kits out of the active list", () => {
    const { unmount } = render(<KitList teamId="t1" kits={[HOME]} archivedKits={[]} />);
    expect(screen.queryByRole("heading", { name: "Archivados" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Recuperar" })).toBeNull();
    unmount();

    render(<KitList teamId="t1" kits={[HOME]} archivedKits={[{ id: "k-old", name: "Retro" }]} />);
    expect(within(screen.getByRole("list", { name: "Equipaciones" })).queryByText("Retro")).toBeNull();
    expect(screen.queryByLabelText("Renombrar equipación «Retro»")).toBeNull();
  });

  it("still offers to restore when the team has no active kit left", () => {
    render(<KitList teamId="t1" kits={[]} archivedKits={[{ id: "k-old", name: "Retro" }]} />);

    expect(screen.getByRole("heading", { name: "Este equipo todavía no tiene equipaciones" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Recuperar" })).toBeInTheDocument();
  });
});
