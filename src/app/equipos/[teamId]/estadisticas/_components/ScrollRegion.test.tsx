import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ScrollRegion } from "@/app/equipos/[teamId]/estadisticas/_components/ScrollRegion";

// jsdom has no layout: give the elements the geometry of a 360 px region over a wider table.
function layout(
  positions: Record<string, { left: number; width: number }>,
  region: { clientWidth: number; stickyWidth: number; scrollWidth?: number; fadeWidth?: number } = { clientWidth: 300, stickyWidth: 100 },
) {
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return positions[this.getAttribute("data-col") ?? ""]?.left ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute("data-scroll-fade")) return region.fadeWidth ?? 0;
    return this.getAttribute("data-sticky") === null ? (positions[this.getAttribute("data-col") ?? ""]?.width ?? 0) : region.stickyWidth;
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "region" ? region.clientWidth : 0;
  });
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "region" ? (region.scrollWidth ?? 0) : 0;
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

  it("keeps the sorted header clear of the right-edge fade when more columns follow it", () => {
    layout(
      { name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 400, width: 80 } },
      { clientWidth: 300, stickyWidth: 100, scrollWidth: 600, fadeWidth: 40 },
    );
    renderRegion("Goles");

    expect(screen.getByRole("region").scrollLeft).toBe(480 + 40 - 300);
  });

  it("scrolls a visible sorted header out from under the fade", () => {
    layout(
      { name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 190, width: 90 } },
      { clientWidth: 300, stickyWidth: 100, scrollWidth: 600, fadeWidth: 40 },
    );
    renderRegion("Goles");

    expect(screen.getByRole("region").scrollLeft).toBe(280 + 40 - 300);
  });

  it("does not reserve room for the fade when the sorted header is the last column", () => {
    layout(
      { name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 400, width: 80 } },
      { clientWidth: 300, stickyWidth: 100, scrollWidth: 480, fadeWidth: 40 },
    );
    renderRegion("Goles");

    expect(screen.getByRole("region").scrollLeft).toBe(480 - 300);
  });

  it("leaves the scroll alone when the sorted header is already visible", () => {
    layout({ name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 400, width: 80 } });
    renderRegion("Partidos");

    expect(screen.getByRole("region").scrollLeft).toBe(0);
  });

  describe("right-edge fade", () => {
    function geometry(scrollWidth: number, clientWidth: number) {
      vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scrollWidth);
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(clientWidth);
    }
    const fade = (container: HTMLElement) => container.querySelector("[data-scroll-fade]") as HTMLElement;

    it("is decorative and does not intercept touches", () => {
      geometry(600, 300);
      const { container } = renderRegion(null);

      expect(fade(container)).toHaveAttribute("aria-hidden", "true");
      expect(fade(container)).toHaveClass("pointer-events-none");
    });

    it("shows while there is more content to the right", () => {
      geometry(600, 300);
      const { container } = renderRegion(null);

      expect(fade(container)).toHaveAttribute("data-visible", "true");
    });

    it("hides when the table fits without scrolling", () => {
      geometry(300, 300);
      const { container } = renderRegion(null);

      expect(fade(container)).toHaveAttribute("data-visible", "false");
    });

    it("hides at the end of the scroll, tolerating a fractional position", () => {
      geometry(600, 300);
      const { container } = renderRegion(null);
      const region = screen.getByRole("region");

      region.scrollLeft = 299.5;
      fireEvent.scroll(region);
      expect(fade(container)).toHaveAttribute("data-visible", "false");

      region.scrollLeft = 100;
      fireEvent.scroll(region);
      expect(fade(container)).toHaveAttribute("data-visible", "true");
    });

    it("updates when the region is resized", () => {
      let notify: () => void = () => {};
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: () => void) {
            notify = callback;
          }
          observe() {}
          disconnect() {}
        },
      );
      geometry(300, 300);
      const { container } = renderRegion(null);
      expect(fade(container)).toHaveAttribute("data-visible", "false");

      geometry(600, 300);
      act(() => notify());
      expect(fade(container)).toHaveAttribute("data-visible", "true");
      vi.unstubAllGlobals();
    });
  });

  it("does nothing without a sorted column (manual order)", () => {
    layout({ name: { left: 0, width: 100 }, matches: { left: 100, width: 90 }, goals: { left: 400, width: 80 } });
    renderRegion(null);

    expect(screen.getByRole("region").scrollLeft).toBe(0);
  });
});
