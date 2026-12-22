import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ScrollRegion } from "@/app/equipos/[teamId]/estadisticas/_components/ScrollRegion";

// jsdom has no layout: give the elements the geometry of a 360 px region over a wider table.
function layout(positions: Record<string, { left: number; width: number }>, region = { clientWidth: 300, stickyWidth: 100 }) {
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return positions[this.getAttribute("data-col") ?? ""]?.left ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("data-sticky") === null ? (positions[this.getAttribute("data-col") ?? ""]?.width ?? 0) : region.stickyWidth;
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "region" ? region.clientWidth : 0;
  });
}

function renderRegion(sorted: "Goles" | "Partidos" | null, props: { sortKey?: string } = {}) {
  return render(
    <ScrollRegion label="Tabla" sortKey={props.sortKey ?? "k"}>
      <table>
        <thead>
          <tr>
            <th scope="col" data-sticky="" data-col="name" aria-sort="none">Nombre</th>
            <th scope="col" data-col="matches" aria-sort={sorted === "Partidos" ? "descending" : "none"}>Partidos</th>
            <th scope="col" data-col="goals" aria-sort={sorted === "Goles" ? "descending" : "none"}>Goles</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" data-sticky="">Ana</th>
          </tr>
        </tbody>
      </table>
    </ScrollRegion>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe("ScrollRegion", () => {
  it("is a focusable, labelled region that scrolls sideways", () => {
    renderRegion(null);

    const region = screen.getByRole("region", { name: "Tabla" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toHaveClass("overflow-x-auto");
  });

  it("scrolls the sorted header into view when it is off to the right", () => {
    layout({ name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 400, width: 80 } });
    renderRegion("Goles");

    expect(screen.getByRole("region").scrollLeft).toBe(480 - 300);
  });

  it("leaves the scroll alone when the sorted header is already visible", () => {
    layout({ name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 400, width: 80 } });
    renderRegion("Partidos");

    expect(screen.getByRole("region").scrollLeft).toBe(0);
  });

  it("does nothing without a sorted column (manual order)", () => {
    layout({ name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 400, width: 80 } });
    renderRegion(null);

    expect(screen.getByRole("region").scrollLeft).toBe(0);
  });
});
