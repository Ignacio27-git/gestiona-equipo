import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { FormationPitch, type PitchPlayer } from "@/app/_components/formation/FormationPitch";
import { FORMATIONS } from "@/application/team/presentation";
import type { Formation } from "@/domain/formation";

const formation = (id: string): Formation => {
  const found = FORMATIONS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};

const player = (index: number, overrides: Partial<PitchPlayer> = {}): PitchPlayer => ({
  id: `p${index}`,
  number: index,
  name: `Jugador ${index}`,
  minutes: 10 + index,
  delta: 0,
  owed: false,
  goalkeeper: index === 1,
  ...overrides,
});

const fill = (f: Formation, count = f.slots.length) =>
  f.slots.slice(0, count).map((slot, index) => ({ slotId: slot.id, player: player(index + 1) }));

const none = new Set<string>();
const base = { selected: none, candidates: none, label: "Campo" } as const;

describe("FormationPitch", () => {
  test("renders a list with one item per slot, positioned by the slot coordinates (S1.1)", () => {
    const f = formation("f7-3-2-1");
    render(<FormationPitch {...base} formation={f} occupants={fill(f)} />);

    const list = screen.getByRole("list", { name: "Campo" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(7);
    expect(screen.getAllByRole("button")).toHaveLength(7);
    for (const slot of f.slots) {
      const item = list.querySelector<HTMLElement>(`[data-slot="${slot.id}"]`);
      expect(item?.style.getPropertyValue("--slot-x")).toBe(String(slot.x));
      expect(item?.style.getPropertyValue("--slot-y")).toBe(String(slot.y));
    }
  });

  test("each slot also carries its narrow place; a six-player row is split into two bands (3-6-1)", () => {
    const f = formation("f11-3-6-1");
    render(<FormationPitch {...base} formation={f} occupants={fill(f)} />);

    const list = screen.getByRole("list", { name: "Campo" });
    const item = (id: string) => list.querySelector<HTMLElement>(`[data-slot="${id}"]`);
    // Wide place untouched; narrow place from the layout helper.
    expect(item("mid-1")?.style.getPropertyValue("--slot-y")).toBe("0.44");
    const yn = (id: string) => Number(item(id)?.style.getPropertyValue("--slot-yn"));
    // Aligned sub-rows: the left player of a pair is in front, its partner behind, both on the same column.
    expect(yn("mid-1")).toBeLessThan(yn("mid-2"));
    expect(item("mid-1")?.style.getPropertyValue("--slot-xn")).toBe(item("mid-2")?.style.getPropertyValue("--slot-xn"));
    expect(item("mid-1")).toHaveAttribute("data-split");
    expect(item("def-1")).not.toHaveAttribute("data-split");
    expect(item("def-1")?.style.getPropertyValue("--slot-x")).toBe(item("def-1")?.style.getPropertyValue("--slot-xn"));
    expect(yn("fwd-1")).toBeCloseTo(0.08, 2);
  });

  test("an occupied slot shows no role text; an empty slot shows the role and tells screen readers it is free (S2.1)", () => {
    const f = formation("f7-3-2-1");
    render(<FormationPitch {...base} formation={f} occupants={fill(f, 6)} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    expect(screen.getByText("DEL")).toBeVisible();
    expect(screen.getByText("Puesto libre: delantero")).toBeInTheDocument();
    expect(screen.queryByText("POR")).not.toBeInTheDocument();
    expect(screen.queryByText("DEF")).not.toBeInTheDocument();
    expect(screen.queryByText("MED")).not.toBeInTheDocument();
  });

  test.each([
    ["gk", "POR", "Puesto libre: portero"],
    ["def-1", "DEF", "Puesto libre: defensa"],
    ["mid-1", "MED", "Puesto libre: medio"],
    ["fwd-1", "DEL", "Puesto libre: delantero"],
  ])("an empty %s slot reads %s", (slotId, short, spoken) => {
    const f = formation("f7-3-2-1");
    const occupants = f.slots.filter((slot) => slot.id !== slotId).map((slot, index) => ({ slotId: slot.id, player: player(index + 1) }));
    render(<FormationPitch {...base} formation={f} occupants={occupants} />);
    expect(screen.getByText(short)).toBeVisible();
    expect(screen.getByText(spoken)).toBeInTheDocument();
  });

  test("an empty slot is not a press target", () => {
    const f = formation("f7-3-2-1");
    const onPress = vi.fn();
    render(<FormationPitch {...base} formation={f} occupants={fill(f, 6)} onPress={onPress} />);

    expect(screen.getAllByRole("button")).toHaveLength(6);
    fireEvent.click(screen.getByText("DEL"));
    expect(onPress).not.toHaveBeenCalled();
  });

  test("with onPressSlot an empty slot is a button that reports its slot id and carries data-free-slot", () => {
    const f = formation("f7-3-2-1");
    const onPressSlot = vi.fn();
    const onPress = vi.fn();
    render(<FormationPitch {...base} formation={f} occupants={fill(f, 5)} onPress={onPress} onPressSlot={onPressSlot} />);

    const free = screen.getAllByRole("button", { name: /^Puesto libre/ });
    expect(free.map((button) => button.getAttribute("data-free-slot"))).toEqual(["mid-2", "fwd-1"]);
    expect(screen.getAllByRole("button")).toHaveLength(7);
    fireEvent.click(free[0] as HTMLElement);
    expect(onPressSlot).toHaveBeenCalledTimes(1);
    expect(onPressSlot).toHaveBeenCalledWith(free[0]?.getAttribute("data-free-slot"));
    expect(onPress).not.toHaveBeenCalled();
  });

  test("a slot button is named after the free role, and an occupied slot is never one", () => {
    const f = formation("f7-3-2-1");
    render(<FormationPitch {...base} formation={f} occupants={fill(f, 6)} onPressSlot={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Puesto libre: delantero" })).toHaveAttribute("data-free-slot", "fwd-1");
    expect(document.querySelectorAll("[data-free-slot]")).toHaveLength(1);
  });

  test("F11 marks its magnets dense (CSS shrinks them on a narrow pitch); F7 uses regular ones (S1.2)", () => {
    const f11 = formation("f11-4-4-2");
    const { unmount } = render(<FormationPitch {...base} formation={f11} occupants={fill(f11)} />);
    const dense = screen.getAllByRole("button");
    expect(dense).toHaveLength(11);
    for (const magnet of dense) expect(magnet).toHaveAttribute("data-density", "dense");
    expect(document.querySelector(".formation-pitch")).toHaveAttribute("data-density", "dense");
    unmount();

    const f7 = formation("f7-3-2-1");
    render(<FormationPitch {...base} formation={f7} occupants={fill(f7)} />);
    const regular = screen.getAllByRole("button");
    expect(regular).toHaveLength(7);
    for (const magnet of regular) expect(magnet).not.toHaveAttribute("data-density");
  });

  test("selected and candidate players map to aria-pressed and data-candidate", () => {
    const f = formation("f7-3-2-1");
    render(<FormationPitch {...base} formation={f} occupants={fill(f)} selected={new Set(["p2"])} candidates={new Set(["p3", "p4"])} />);

    const magnets = screen.getAllByRole("button");
    const pressed = magnets.filter((magnet) => magnet.getAttribute("aria-pressed") === "true");
    expect(pressed.map((magnet) => magnet.getAttribute("data-player-id"))).toEqual(["p2"]);
    const candidates = magnets.filter((magnet) => magnet.hasAttribute("data-candidate"));
    expect(candidates.map((magnet) => magnet.getAttribute("data-player-id"))).toEqual(["p3", "p4"]);
  });

  test("pressing a magnet reports its player id, also the selected one so the parent can cancel", () => {
    const f = formation("f7-3-2-1");
    const onPress = vi.fn();
    render(<FormationPitch {...base} formation={f} occupants={fill(f)} selected={new Set(["p2"])} onPress={onPress} />);

    fireEvent.click(screen.getByRole("button", { name: /Jugador 5,/ }));
    fireEvent.click(screen.getByRole("button", { name: /Jugador 2,/ }));
    expect(onPress.mock.calls).toEqual([["p5"], ["p2"]]);
  });

  test("keeps the magnet locators of the live console: place pitch and the player id", () => {
    const f = formation("f7-3-2-1");
    render(<FormationPitch {...base} formation={f} occupants={fill(f)} />);
    for (const magnet of screen.getAllByRole("button")) {
      expect(magnet).toHaveAttribute("data-place", "pitch");
      expect(magnet.getAttribute("data-player-id")).toMatch(/^p[1-7]$/);
    }
  });

  test("the DOM follows the occupants order, so a swap keeps each magnet's node and focus", () => {
    const f = formation("f7-3-2-1");
    const occupants = fill(f);
    const { rerender } = render(<FormationPitch {...base} formation={f} occupants={occupants} />);
    const before = screen.getByRole("button", { name: /Jugador 2,/ });
    before.focus();

    const swapped = occupants.map((occupant) => {
      if (occupant.slotId === f.slots[1]?.id) return { ...occupant, slotId: f.slots[2]?.id as string };
      if (occupant.slotId === f.slots[2]?.id) return { ...occupant, slotId: f.slots[1]?.id as string };
      return occupant;
    });
    rerender(<FormationPitch {...base} formation={f} occupants={swapped} />);

    const after = screen.getByRole("button", { name: /Jugador 2,/ });
    expect(after).toBe(before);
    expect(after).toHaveFocus();
    expect(after.closest("li")).toHaveAttribute("data-slot", f.slots[2]?.id);
    expect(screen.getAllByRole("button").map((magnet) => magnet.getAttribute("data-player-id"))).toEqual(
      occupants.map((occupant) => occupant.player.id),
    );
  });

  test("a magnet being dragged is marked on its slot", () => {
    const f = formation("f7-3-2-1");
    render(<FormationPitch {...base} formation={f} occupants={fill(f)} draggingId="p3" />);
    const dragging = screen.getAllByRole("listitem").filter((item) => item.hasAttribute("data-dragging"));
    expect(dragging).toHaveLength(1);
    expect(within(dragging[0] as HTMLElement).getByRole("button")).toHaveAttribute("data-player-id", "p3");
  });

  test("with candidates it announces how to finish the swap; without them it stays silent", () => {
    const f = formation("f7-3-2-1");
    const { rerender } = render(<FormationPitch {...base} formation={f} occupants={fill(f)} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    rerender(<FormationPitch {...base} formation={f} occupants={fill(f)} selected={new Set(["p2"])} candidates={new Set(["p3"])} />);
    expect(screen.getByRole("status")).toHaveTextContent("Toca a otro jugador del campo para intercambiarlos, o al mismo para cancelar.");
  });

  test("with a pressable free slot the hint also offers the move", () => {
    const f = formation("f7-3-2-1");
    const occupants = fill(f).slice(0, 6);
    const { rerender } = render(<FormationPitch {...base} formation={f} occupants={occupants} selected={new Set(["p2"])} candidates={new Set(["p3"])} />);
    expect(screen.getByRole("status")).toHaveTextContent("Toca a otro jugador del campo para intercambiarlos, o al mismo para cancelar.");

    rerender(
      <FormationPitch {...base} formation={f} occupants={occupants} selected={new Set(["p2"])} candidates={new Set(["p3"])} onPressSlot={() => {}} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Toca a otro jugador del campo para intercambiarlos, un puesto libre para moverlo o al mismo para cancelar.",
    );
  });

  test("uses no marker token anywhere in the pitch markup (D-42)", () => {
    const f = formation("f11-4-4-2");
    const { container } = render(<FormationPitch {...base} formation={f} occupants={fill(f, 9)} selected={new Set(["p2"])} candidates={new Set(["p3"])} />);
    expect(container.innerHTML).not.toMatch(/marker/);
  });
});
