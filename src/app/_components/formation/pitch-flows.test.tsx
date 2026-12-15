import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useReducer, useState } from "react";
import { describe, expect, test } from "vitest";

import { FormationPitch, type PitchPlayer } from "@/app/_components/formation/FormationPitch";
import { SwapBar } from "@/app/_components/formation/SwapBar";
import {
  activeBar,
  anchorOf,
  IDLE,
  pitchSelection,
  selectionView,
  type Pick,
  type PitchSelection,
} from "@/app/_components/formation/pitch-selection";
import { Magnet } from "@/app/_components/magnet/Magnet";
import { useMagnetDrag } from "@/app/_components/magnet/use-magnet-drag";
import { SubstitutionBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SubstitutionBar";
import { FORMATIONS } from "@/application/team/presentation";

const FORMATION = FORMATIONS.find((formation) => formation.id === "f7-3-2-1")!;
const player = (id: string, number: number): PitchPlayer => ({
  id,
  number,
  name: `Jugador ${id.toUpperCase()}`,
  minutes: 10,
  delta: 0,
  owed: false,
  goalkeeper: id === "a",
});
const PITCH = ["a", "b", "c", "d", "e", "f", "g"].map((id, index) => player(id, index + 1));
const BENCH = ["x", "y", "z"].map((id, index) => player(id, 20 + index));

/** Parent wiring that 2.3 and 2.4 will repeat: reducer, drag with a pitch-wide rule, one bar at a time. */
function Harness({ elementAt }: { elementAt?: (x: number, y: number) => Element | null }) {
  const [state, dispatch] = useReducer(pitchSelection, IDLE as PitchSelection);
  const [slots, setSlots] = useState(() => new Map(PITCH.map((p, index) => [p.id, FORMATION.slots[index]!.id])));
  const { containerProps, draggingId } = useMagnetDrag({
    onDrop: (from, onto) => dispatch({ type: "drop", from, onto }),
    accepts: (from, onto) => from.playerId !== onto.playerId,
    elementAt,
  });
  const nameOf = (id: string) => [...PITCH, ...BENCH].find((p) => p.id === id)?.name ?? id;
  const view = selectionView(state, new Set(PITCH.map((p) => p.id)));
  const bar = activeBar(state);

  const cancel = () => {
    const anchor = anchorOf(state);
    dispatch({ type: "cancel" });
    if (anchor) document.querySelector<HTMLElement>(`[data-player-id="${anchor}"]`)?.focus();
  };
  const press = (pick: Pick) => dispatch({ type: "tap", pick });

  return (
    <div
      {...containerProps}
      onKeyDown={(event) => {
        if (event.key === "Escape") cancel();
      }}
    >
      <FormationPitch
        formation={FORMATION}
        label="Campo"
        occupants={PITCH.map((p) => ({ slotId: slots.get(p.id)!, player: p }))}
        selected={view.selected}
        candidates={view.candidates}
        draggingId={draggingId}
        onPress={(id) => press({ place: "pitch", playerId: id })}
      />
      <ul aria-label="Banquillo">
        {BENCH.map((p) => (
          <li key={p.id}>
            <Magnet
              place="bench"
              playerId={p.id}
              number={p.number}
              name={p.name}
              minutes={p.minutes}
              delta={p.delta}
              owed={p.owed}
              goalkeeper={false}
              selected={view.selected.has(p.id)}
              onPress={() => press({ place: "bench", playerId: p.id })}
            />
          </li>
        ))}
      </ul>
      <p data-testid="outside">fuera</p>
      {state.kind === "swap" ? (
        <SwapBar
          firstName={nameOf(state.first)}
          secondName={nameOf(state.second)}
          onCancel={cancel}
          onConfirm={() => {
            setSlots((current) => {
              const next = new Map(current);
              next.set(state.first, current.get(state.second)!);
              next.set(state.second, current.get(state.first)!);
              return next;
            });
            dispatch({ type: "cancel" });
          }}
        />
      ) : null}
      {state.kind === "substitution" ? (
        <SubstitutionBar outName={nameOf(state.out)} inName={nameOf(state.in)} warnings={[]} disabled={false} onConfirm={cancel} onCancel={cancel} />
      ) : null}
      <span data-testid="bars">{bar ?? "none"}</span>
    </div>
  );
}

const magnet = (id: string) => document.querySelector<HTMLElement>(`[data-player-id="${id}"]`) as HTMLElement;
/** Enter or Space on a focused native button is a click: jsdom has no key-to-click synthesis, so the click stands in. */
const activate = (id: string) => {
  act(() => magnet(id).focus());
  fireEvent.click(magnet(id));
};
const swapBar = () => screen.queryByRole("group", { name: "Confirmar el intercambio" });
const substitutionBar = () => screen.queryByRole("group", { name: "Confirmar el cambio" });
const slotOf = (id: string) => magnet(id).closest("li")?.getAttribute("data-slot");

describe("pitch selection flows", () => {
  test("keyboard: activate A then B opens the swap bar with the focus on «Intercambiar»; Enter confirms and the magnets trade slots (S7.1)", () => {
    render(<Harness />);
    const slotA = slotOf("a");
    const slotB = slotOf("b");

    activate("a");
    activate("b");

    expect(swapBar()).toBeInTheDocument();
    expect(within(swapBar() as HTMLElement).getByText("Jugador A")).toBeInTheDocument();
    expect(within(swapBar() as HTMLElement).getByText("Jugador B")).toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Intercambiar" });
    expect(confirm).toHaveFocus();

    fireEvent.click(confirm);

    expect(swapBar()).not.toBeInTheDocument();
    expect(slotOf("a")).toBe(slotB);
    expect(slotOf("b")).toBe(slotA);
  });

  test("a single pitch selection shows no bar: the magnet is lifted, the others pulse and a hint is announced (S4.1)", () => {
    render(<Harness />);
    activate("c");

    expect(swapBar()).not.toBeInTheDocument();
    expect(substitutionBar()).not.toBeInTheDocument();
    expect(magnet("c")).toHaveAttribute("aria-pressed", "true");
    const candidates = PITCH.filter((p) => magnet(p.id).hasAttribute("data-candidate")).map((p) => p.id);
    expect(candidates).toEqual(["a", "b", "d", "e", "f", "g"]);
    expect(screen.getByRole("status")).toHaveTextContent("Toca a otro jugador del campo para intercambiarlos");
  });

  test("tapping the selected magnet again cancels it and stops the pulse (S4.4, S8.3)", () => {
    render(<Harness />);
    activate("c");
    activate("c");

    expect(magnet("c")).toHaveAttribute("aria-pressed", "false");
    expect(document.querySelectorAll("[data-candidate]")).toHaveLength(0);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(swapBar()).not.toBeInTheDocument();
  });

  test("a third tap on another pitch player with the swap ready restarts the selection there: one bar at most (S4.8)", () => {
    render(<Harness />);
    activate("a");
    activate("b");
    expect(swapBar()).toBeInTheDocument();

    activate("c");

    expect(swapBar()).not.toBeInTheDocument();
    expect(substitutionBar()).not.toBeInTheDocument();
    expect(magnet("c")).toHaveAttribute("aria-pressed", "true");
    expect(magnet("a")).toHaveAttribute("aria-pressed", "false");
    expect(magnet("b")).toHaveAttribute("aria-pressed", "false");
  });

  test("a bench tap with the swap ready becomes «Sale B · Entra» and the swap bar is gone (S4.5)", () => {
    render(<Harness />);
    activate("a");
    activate("b");
    activate("x");

    expect(swapBar()).not.toBeInTheDocument();
    const bar = substitutionBar() as HTMLElement;
    expect(bar).toHaveTextContent("Sale Jugador B");
    expect(bar).toHaveTextContent("Entra Jugador X");
    expect(screen.getByTestId("bars")).toHaveTextContent("substitution");
  });

  test("pitch then bench opens only the substitution bar", () => {
    render(<Harness />);
    activate("d");
    activate("y");

    expect(substitutionBar()).toHaveTextContent("Sale Jugador D");
    expect(swapBar()).not.toBeInTheDocument();
  });

  test("«Cancelar» returns the focus to the magnet that was selected (S6.3)", () => {
    render(<Harness />);
    activate("a");
    activate("b");

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(swapBar()).not.toBeInTheDocument();
    expect(magnet("a")).toHaveFocus();
  });

  test("Escape on the bar cancels and returns the focus to the selected magnet (S6.3)", () => {
    render(<Harness />);
    activate("c");
    activate("d");

    fireEvent.keyDown(screen.getByRole("button", { name: "Intercambiar" }), { key: "Escape" });

    expect(swapBar()).not.toBeInTheDocument();
    expect(magnet("c")).toHaveFocus();
    expect(magnet("c")).toHaveAttribute("aria-pressed", "false");
  });

  const dragAOnto = (target: () => Element | null) => {
    render(<Harness elementAt={target} />);
    fireEvent.pointerDown(magnet("a"), { pointerId: 1, clientX: 0, clientY: 0, button: 0, isPrimary: true });
    fireEvent.pointerMove(magnet("a"), { pointerId: 1, clientX: 40, clientY: 40 });
    fireEvent.pointerUp(magnet("a"), { pointerId: 1, clientX: 50, clientY: 50 });
  };

  test("dragging a pitch magnet onto another pitch magnet opens the swap bar (S5.1)", () => {
    dragAOnto(() => magnet("b"));

    const bar = swapBar() as HTMLElement;
    expect(within(bar).getByText("Jugador A")).toBeInTheDocument();
    expect(within(bar).getByText("Jugador B")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Intercambiar" })).toHaveFocus();
  });

  test("dragging onto a bench magnet opens the substitution bar, never both bars", () => {
    dragAOnto(() => magnet("z"));

    expect(substitutionBar()).toHaveTextContent("Entra Jugador Z");
    expect(swapBar()).not.toBeInTheDocument();
  });

  test("a drop over empty page area, or on the dragged magnet itself, opens nothing (S5.2)", () => {
    dragAOnto(() => screen.getByTestId("outside"));
    expect(swapBar()).not.toBeInTheDocument();
    expect(substitutionBar()).not.toBeInTheDocument();
    expect(screen.getByTestId("bars")).toHaveTextContent("none");
  });

  test("a drop on itself opens nothing", () => {
    dragAOnto(() => magnet("a"));
    expect(swapBar()).not.toBeInTheDocument();
    expect(screen.getByTestId("bars")).toHaveTextContent("none");
  });
});
