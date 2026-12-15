import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { useMagnetDrag, type MagnetPick } from "@/app/_components/magnet/use-magnet-drag";

type AcceptsRule = (from: MagnetPick, onto: MagnetPick) => boolean;

function Harness({ onDrop, onClick, elementAt, accepts }: { onDrop: (from: unknown, onto: unknown) => void; onClick: () => void; elementAt: (x: number, y: number) => Element | null; accepts?: AcceptsRule }) {
  const { containerProps, draggingId } = useMagnetDrag({ onDrop, elementAt, accepts });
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

function setup(target: () => Element | null, accepts?: AcceptsRule) {
  const onDrop = vi.fn();
  const onClick = vi.fn();
  render(<Harness onDrop={onDrop} onClick={onClick} elementAt={target} accepts={accepts} />);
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

describe("useMagnetDrag accepts rule (opt-in)", () => {
  const dragAOnto = (target: () => Element | null, accepts?: AcceptsRule) => {
    const result = setup(target, accepts);
    down(A(), 0, 0);
    move(A(), 30, 30);
    up(A(), 40, 40);
    return result;
  };

  const pitchOnly = () => (
    <>
      <button data-player-id="c" data-place="pitch">C</button>
    </>
  );

  test("a custom rule can allow a drop between two pitch magnets", () => {
    const onDrop = vi.fn();
    const onClick = vi.fn();
    const accepts: AcceptsRule = (from, onto) => from.playerId !== onto.playerId;
    function Pitch() {
      const { containerProps } = useMagnetDrag({ onDrop, elementAt: () => screen.getByText("C"), accepts });
      return (
        <div {...containerProps}>
          <button data-player-id="a" data-place="pitch" onClick={onClick}>A</button>
          {pitchOnly()}
        </div>
      );
    }
    render(<Pitch />);
    down(A(), 0, 0);
    move(A(), 30, 30);
    up(A(), 40, 40);
    expect(onDrop).toHaveBeenCalledWith({ place: "pitch", playerId: "a" }, { place: "pitch", playerId: "c" });
  });

  test("a custom rule is consulted with the dragged and the target pick, and can refuse", () => {
    const accepts = vi.fn<AcceptsRule>(() => false);
    const { onDrop } = dragAOnto(() => B(), accepts);
    expect(accepts).toHaveBeenCalledWith({ place: "pitch", playerId: "a" }, { place: "bench", playerId: "b" });
    expect(onDrop).not.toHaveBeenCalled();
  });

  test("a custom rule never lets a magnet drop onto itself", () => {
    const { onDrop } = dragAOnto(() => A(), () => true);
    expect(onDrop).not.toHaveBeenCalled();
  });

  test("without a rule the default stays: only a magnet of the other side accepts the drop", () => {
    const other = dragAOnto(() => B());
    expect(other.onDrop).toHaveBeenCalledTimes(1);
    document.body.innerHTML = "";
    const same = dragAOnto(() => A());
    expect(same.onDrop).not.toHaveBeenCalled();
  });
});
