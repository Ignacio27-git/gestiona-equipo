import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/estadisticas/actions", () => ({ setStatsSortAction: vi.fn() }));

import { SeasonStatsTable } from "@/app/equipos/[teamId]/estadisticas/_components/SeasonStatsTable";
import type { SeasonStatsRow } from "@/application/stats/presentation";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";

const row = (name: string, extra: Partial<SeasonStatsRow> = {}): SeasonStatsRow => ({
  key: name,
  name,
  numbers: [],
  kind: "player",
  matchesPlayed: 0,
  seconds: 0,
  goals: 0,
  ...extra,
});

const LUCIA = row("Lucía", { numbers: [7, 10], matchesPlayed: 2, seconds: 2140, goals: 3 });
const MARTA = row("Marta");
const LEO = row("Leo", { kind: "guest", matchesPlayed: 1, seconds: 600, goals: 1 });
const PACO = row("Paco", { kind: "archived", numbers: [4], matchesPlayed: 1, seconds: 600 });

const cellsOf = (tableRow: HTMLElement): (string | null)[] => Array.from(tableRow.querySelectorAll("th, td")).map((cell) => cell.textContent);

function renderTable(rows: SeasonStatsRow[], sort: Parameters<typeof SeasonStatsTable>[0]["sort"] = { column: "manual" }, empty = false) {
  return render(<SeasonStatsTable teamId={TEAM} rows={rows} sort={sort} empty={empty} />);
}

describe("SeasonStatsTable", () => {
  it("shows the six columns and one row per player with their figures", () => {
    renderTable([LUCIA, MARTA]);

    const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);
    expect(headers).toEqual(["Nombre", "Partidos", "Minutos", "Media", "Goles", "Números"]);
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    const lucia = cellsOf(rows[0]!);
    expect(lucia).toEqual(["Lucía", "2", "35", "17", "3", "7 / 10"]);
  });

  it("shows a dash as the average and as the numbers for a player without matches or shirt numbers", () => {
    renderTable([MARTA]);

    const cells = cellsOf(screen.getAllByRole("row")[1]!);
    expect(cells).toEqual(["Marta", "0", "0", "—", "0", "—"]);
  });

  it("marks guests and archived players in the name cell", () => {
    renderTable([LUCIA, PACO, LEO]);

    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]!).queryByText("Invitado")).toBeNull();
    expect(within(rows[0]!).queryByText("Archivado")).toBeNull();
    expect(within(rows[1]!).getByText("Archivado")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("Invitado")).toBeInTheDocument();
    expect(within(rows[2]!).getByRole("rowheader")).toHaveTextContent("Leo");
  });

  it("offers a submit button per sortable header that asks for the next order", () => {
    renderTable([LUCIA]);

    const goles = screen.getByRole("button", { name: "Goles" });
    expect(goles).toHaveAttribute("type", "submit");
    expect(goles).toHaveAttribute("name", "orden");
    expect(goles).toHaveAttribute("value", "goles-desc");
    expect(screen.getByRole("button", { name: "Nombre" })).toHaveAttribute("value", "nombre-asc");
    expect(screen.getByRole("button", { name: "Media" })).toHaveAttribute("value", "media-desc");
    expect(screen.getByDisplayValue(TEAM)).toHaveAttribute("name", "teamId");
    expect(screen.queryByRole("button", { name: "Números" })).toBeNull();
  });

  it("reflects the active order in aria-sort and reverses it on the next tap", () => {
    renderTable([LUCIA], { column: "goals", direction: "desc" });

    expect(screen.getByRole("columnheader", { name: "Goles" })).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("button", { name: "Goles" })).toHaveAttribute("value", "goles-asc");
    expect(screen.getByRole("columnheader", { name: "Nombre" })).toHaveAttribute("aria-sort", "none");
    expect(screen.getByRole("columnheader", { name: "Números" })).not.toHaveAttribute("aria-sort");
  });

  it("reports ascending order and starts the other columns from their first tap", () => {
    renderTable([LUCIA], { column: "name", direction: "asc" });

    expect(screen.getByRole("columnheader", { name: "Nombre" })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("button", { name: "Nombre" })).toHaveAttribute("value", "nombre-desc");
    expect(screen.getByRole("button", { name: "Minutos" })).toHaveAttribute("value", "minutos-desc");
  });

  it("scrolls horizontally inside a focusable region and keeps the name column in place", () => {
    renderTable([LUCIA]);

    const region = screen.getByRole("region", { name: "Estadísticas de la temporada" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Nombre" })).toHaveClass("sticky");
    expect(screen.getByRole("rowheader", { name: "Lucía" })).toHaveClass("sticky");
  });

  it("shows only the message, not a table of zeros, when no match has finished yet", () => {
    renderTable([MARTA], { column: "manual" }, true);

    expect(screen.getByText("Todavía no hay partidos terminados. Las estadísticas aparecen cuando termina el primero.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("gives the sticky name cells an edge so the scrolled columns do not run into them", () => {
    renderTable([LUCIA]);

    expect(screen.getByRole("columnheader", { name: "Nombre" })).toHaveClass("border-r");
    expect(screen.getByRole("rowheader", { name: "Lucía" })).toHaveClass("border-r");
  });

  it("keeps the focus ring of a header button inside the scroll region", () => {
    renderTable([LUCIA]);

    expect(screen.getByRole("button", { name: "Goles" })).toHaveClass("focus-visible:-outline-offset-3");
  });

  it("shows no empty-state message when matches were counted", () => {
    renderTable([LUCIA]);

    expect(screen.queryByText(/Todavía no hay partidos terminados/)).toBeNull();
  });

  it("shows only the message when there is no squad and nothing to count", () => {
    renderTable([], { column: "manual" }, true);

    expect(screen.getByText(/Todavía no hay partidos terminados/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
