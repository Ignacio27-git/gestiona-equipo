import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/partidos/actions", () => ({ restoreMatchAction: vi.fn() }));

import { CalendarSection } from "@/app/equipos/[teamId]/partidos/_components/CalendarSection";

const match = (id: string, opponent: string, kitId: string | null = null) => ({
  id,
  opponent,
  isHome: true,
  kitId,
  date: "2026-12-20",
  kickoffAt: null,
  round: null,
  competition: null,
});

const BASE = { teamId: "t1", heading: "Próximos", listLabel: "Partidos próximos", empty: "No hay partidos próximos.", kitNames: { "k-home": "Home" } };

describe("CalendarSection", () => {
  it("lists the matches in the order it is given, under its heading", () => {
    render(<CalendarSection {...BASE} matches={[match("m1", "Betis"), match("m2", "Sevilla")]} />);

    expect(screen.getByRole("heading", { level: 2, name: "Próximos" })).toBeInTheDocument();
    const rows = within(screen.getByRole("list", { name: "Partidos próximos" })).getAllByRole("listitem");
    expect(rows.map((row) => within(row).getByText(/^(Betis|Sevilla)$/).textContent)).toEqual(["Betis", "Sevilla"]);
    expect(screen.queryByText("No hay partidos próximos.")).toBeNull();
  });

  it("resolves the kit of a match by id, archived kits included in the lookup", () => {
    render(<CalendarSection {...BASE} matches={[match("m1", "Betis", "k-home")]} />);

    expect(screen.getByText("Home")).toBeInTheDocument();
  });

  it("shows its empty state instead of a list when there are no matches", () => {
    render(<CalendarSection {...BASE} matches={[]} />);

    expect(screen.getByRole("heading", { level: 2, name: "Próximos" })).toBeInTheDocument();
    expect(screen.getByText("No hay partidos próximos.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("is absent altogether when it has no matches and no empty state (Archivados)", () => {
    const { container } = render(<CalendarSection {...BASE} empty={null} matches={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("archived rows offer Recuperar", () => {
    render(<CalendarSection {...BASE} heading="Archivados" listLabel="Partidos archivados" empty={null} archived matches={[match("m9", "Cádiz")]} />);

    expect(screen.getByRole("button", { name: "Recuperar partido contra Cádiz" })).toBeInTheDocument();
  });
});
