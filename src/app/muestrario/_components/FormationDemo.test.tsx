import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { FormationDemo } from "@/app/muestrario/_components/FormationDemo";

const magnet = (id: string) => document.querySelector<HTMLElement>(`[data-player-id="${id}"]`) as HTMLElement;
const pitchMagnets = () => document.querySelectorAll('[data-place="pitch"]');
const benchMagnets = () => document.querySelectorAll('[data-place="bench"]');
const slotOf = (id: string) => magnet(id).closest("li")?.getAttribute("data-slot");

describe("FormationDemo", () => {
  test("starts as football 7 with seven magnets on the pitch and three on the bench", () => {
    render(<FormationDemo />);
    expect(screen.getByRole("button", { name: "Fútbol 7" })).toHaveAttribute("aria-pressed", "true");
    expect(pitchMagnets()).toHaveLength(7);
    expect(benchMagnets()).toHaveLength(3);
    expect(screen.getByRole("combobox", { name: "Formación" })).toHaveValue("f7-3-2-1");
  });

  test.each([
    ["Fútbol 8", 8, 4],
    ["Fútbol 11", 11, 9],
  ])("choosing %s shows %i magnets and %i formations", (name, players, formations) => {
    render(<FormationDemo />);
    fireEvent.click(screen.getByRole("button", { name }));
    expect(screen.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    expect(pitchMagnets()).toHaveLength(players);
    expect(within(screen.getByRole("combobox", { name: "Formación" })).getAllByRole("option")).toHaveLength(formations);
  });

  test("F11 magnets are dense (compact only on a narrow pitch), F7 magnets are regular", () => {
    render(<FormationDemo />);
    for (const element of pitchMagnets()) expect(element).not.toHaveAttribute("data-density");
    fireEvent.click(screen.getByRole("button", { name: "Fútbol 11" }));
    for (const element of pitchMagnets()) expect(element).toHaveAttribute("data-density", "dense");
  });

  test("changing the formation re-slots the same players by slot index (S10.1)", () => {
    render(<FormationDemo />);
    expect(slotOf("d5")).toBe("mid-1");
    fireEvent.change(screen.getByRole("combobox", { name: "Formación" }), { target: { value: "f7-2-3-1" } });
    expect(slotOf("d5")).toBe("mid-2");
    expect(pitchMagnets()).toHaveLength(7);
  });

  test("a single selection shows no bar; two pitch magnets open only the swap bar and confirming swaps their slots", () => {
    render(<FormationDemo />);
    const first = slotOf("d2");
    const second = slotOf("d3");

    fireEvent.click(magnet("d2"));
    expect(screen.queryByRole("group", { name: /Confirmar/ })).not.toBeInTheDocument();

    fireEvent.click(magnet("d3"));
    expect(screen.getByRole("group", { name: "Confirmar el intercambio" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(screen.queryByRole("group", { name: "Confirmar el intercambio" })).not.toBeInTheDocument();
    expect(slotOf("d2")).toBe(second);
    expect(slotOf("d3")).toBe(first);
  });

  test("a pitch magnet and a bench magnet open only the substitution bar; «Cambio» puts the bench player in the slot", () => {
    render(<FormationDemo />);
    const slot = slotOf("d4");

    fireEvent.click(magnet("d4"));
    fireEvent.click(magnet("b12"));
    expect(screen.getByRole("group", { name: "Confirmar el cambio" })).toHaveTextContent("Sale Leo M.");
    expect(screen.queryByRole("group", { name: "Confirmar el intercambio" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
    expect(slotOf("b12")).toBe(slot);
    expect(magnet("b12")).toHaveAttribute("data-place", "pitch");
    expect(magnet("d4")).toHaveAttribute("data-place", "bench");
  });

  test("Cancelar returns the focus to the selected magnet", () => {
    render(<FormationDemo />);
    fireEvent.click(magnet("d2"));
    fireEvent.click(magnet("d3"));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(magnet("d2")).toHaveFocus();
  });

  test("the selection UI (pitch and swap bar) uses no marker token; only the owed badge of a bench player does (D-42)", () => {
    render(<FormationDemo />);
    fireEvent.click(magnet("d2"));
    fireEvent.click(magnet("d3"));
    expect(document.querySelector(".formation-pitch")?.innerHTML).not.toMatch(/marker/);
    expect(screen.getByRole("group", { name: "Confirmar el intercambio" }).innerHTML).not.toMatch(/marker/);
  });
});
