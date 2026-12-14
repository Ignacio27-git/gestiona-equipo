import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { useMagnetDrag } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-magnet-drag";

function Harness({ onDrop, onClick, elementAt }: { onDrop: (from: unknown, onto: unknown) => void; onClick: () => void; elementAt: (x: number, y: number) => Element | null }) {
  const { containerProps, draggingId } = useMagnetDrag({ onDrop, elementAt });
  return (
    <div {...containerProps} data-testid="field" data-dragging={draggingId ?? ""}>
      <button data-player-id="a" data-place="pitch" onClick={onClick}>A</button>
      <button data-player-id="b" data-place="bench" onClick={onClick}>B</button>
      <span data-testid="outside">x</span>
    </div>
  );
}

const A = () => screen.getByText("A");
const B = () => screen.getByText("B");
const down = (el: Element, x = 0, y = 0) => fireEvent.pointerDown(el, { pointerId: 1, clientX: x, clientY: y, button: 0, isPrimary: true });
const move = (el: Element, x: number, y: number) => fireEvent.pointerMove(el, { pointerId: 1, clientX: x, clientY: y });
const up = (el: Element, x: number, y: number) => fireEvent.pointerUp(el, { pointerId: 1, clientX: x, clientY: y });

function setup(target: () => Element | null) {
  const onDrop = vi.fn();
  const onClick = vi.fn();
  render(<Harness onDrop={onDrop} onClick={onClick} elementAt={target} />);
  return { onDrop, onClick };
}

describe("useMagnetDrag", () => {
  test("dragging a magnet onto a magnet of the other side drops the pair (S4.9)", () => {
    const { onDrop } = setup(() => B());
    down(A(), 0, 0);
    move(A(), 30, 30);
    expect(screen.getByTestId("field")).toHaveAttribute("data-dragging", "a");
    up(A(), 40, 40);
    expect(onDrop).toHaveBeenCalledWith({ place: "pitch", playerId: "a" }, { place: "bench", playerId: "b" });
    expect(screen.getByTestId("field")).toHaveAttribute("data-dragging", "");
  });

  test("the click that ends a drag does not also select the magnet", () => {
    const { onClick } = setup(() => B());
    down(A(), 0, 0);
    move(A(), 30, 30);
    up(A(), 40, 40);
    fireEvent.click(A());
    expect(onClick).not.toHaveBeenCalled();
  });

  test("a press that barely moves is a tap: no drag, the click goes through", () => {
    const { onDrop, onClick } = setup(() => B());
    down(A(), 0, 0);
    move(A(), 2, 2);
    expect(screen.getByTestId("field")).toHaveAttribute("data-dragging", "");
    up(A(), 2, 2);
    fireEvent.click(A());
    expect(onDrop).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("dropping on nothing, on itself or on the same side drops nothing", () => {
    const targets: Array<() => Element | null> = [() => null, () => A(), () => screen.getByTestId("outside")];
    for (const target of targets) {
      const { onDrop } = setup(target);
      down(A(), 0, 0);
      move(A(), 30, 30);
      up(A(), 40, 40);
      expect(onDrop).not.toHaveBeenCalled();
      document.body.innerHTML = "";
    }
  });

  test("a cancelled pointer ends the drag without a drop", () => {
    const { onDrop } = setup(() => B());
    down(A(), 0, 0);
    move(A(), 30, 30);
    fireEvent.pointerCancel(A(), { pointerId: 1 });
    expect(screen.getByTestId("field")).toHaveAttribute("data-dragging", "");
    up(A(), 40, 40);
    expect(onDrop).not.toHaveBeenCalled();
  });

  test("a press outside any magnet starts nothing", () => {
    const { onDrop } = setup(() => B());
    down(screen.getByTestId("outside"), 0, 0);
    move(screen.getByTestId("outside"), 30, 30);
    up(screen.getByTestId("outside"), 40, 40);
    expect(onDrop).not.toHaveBeenCalled();
  });
});
