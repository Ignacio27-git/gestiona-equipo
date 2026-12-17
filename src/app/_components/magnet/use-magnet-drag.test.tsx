import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { useMagnetDrag, type DropTarget, type MagnetPick } from "@/app/_components/magnet/use-magnet-drag";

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

describe("useMagnetDrag drop targets (opt-in)", () => {
  function Board({ onDrop, accepts }: { onDrop: (from: unknown, onto: unknown) => void; accepts?: (from: unknown, onto: unknown) => boolean }) {
    const { containerProps } = useMagnetDrag<MagnetPick, DropTarget>({
      onDrop,
      accepts: accepts as ((from: MagnetPick, onto: DropTarget) => boolean) | undefined,
      elementAt: () => target.current,
    });
    return (
      <div {...containerProps}>
        <button data-player-id="a" data-place="pitch">A</button>
        <button data-player-id="b" data-place="bench">B</button>
        <button data-free-slot="fwd-1" data-testid="slot">slot</button>
        <section data-drop-zone="bench" data-testid="bench-zone">
          <button data-player-id="c" data-place="bench">C</button>
        </section>
        <section data-drop-zone="out" data-testid="out-zone">
          <button data-player-id="o" data-place="out">O</button>
          <span data-testid="out-gap">gap</span>
        </section>
        <section data-drop-zone="bench" data-testid="slot-in-zone">
          <button data-free-slot="mid-1" data-testid="nested-slot">nested</button>
        </section>
      </div>
    );
  }
  const target: { current: Element | null } = { current: null };
  const dragFrom = (source: Element, over: Element | null) => {
    target.current = over;
    down(source, 0, 0);
    move(source, 30, 30);
    up(source, 40, 40);
  };
  const wide = () => true;
  const O = () => screen.getByText("O");

  test("a free slot resolves to a slot target with its id", () => {
    const onDrop = vi.fn();
    render(<Board onDrop={onDrop} accepts={wide} />);
    dragFrom(B(), screen.getByTestId("slot"));
    expect(onDrop).toHaveBeenCalledWith({ place: "bench", playerId: "b" }, { place: "slot", slotId: "fwd-1" });
  });

  test("a zone resolves to a zone target; a magnet inside it wins over the zone", () => {
    const onDrop = vi.fn();
    render(<Board onDrop={onDrop} accepts={wide} />);
    dragFrom(A(), screen.getByTestId("bench-zone"));
    expect(onDrop).toHaveBeenLastCalledWith({ place: "pitch", playerId: "a" }, { place: "zone", zone: "bench" });
    dragFrom(A(), screen.getByText("C"));
    expect(onDrop).toHaveBeenLastCalledWith({ place: "pitch", playerId: "a" }, { place: "bench", playerId: "c" });
  });

  test("a free slot wins over the zone that contains it", () => {
    const onDrop = vi.fn();
    render(<Board onDrop={onDrop} accepts={wide} />);
    dragFrom(A(), screen.getByTestId("nested-slot"));
    expect(onDrop).toHaveBeenCalledWith({ place: "pitch", playerId: "a" }, { place: "slot", slotId: "mid-1" });
  });

  test("an out magnet can be dragged, and as a target it resolves to its zone", () => {
    const onDrop = vi.fn();
    render(<Board onDrop={onDrop} accepts={wide} />);
    dragFrom(O(), screen.getByText("C"));
    expect(onDrop).toHaveBeenLastCalledWith({ place: "out", playerId: "o" }, { place: "bench", playerId: "c" });
    dragFrom(A(), O());
    expect(onDrop).toHaveBeenLastCalledWith({ place: "pitch", playerId: "a" }, { place: "zone", zone: "out" });
    dragFrom(A(), screen.getByTestId("out-gap"));
    expect(onDrop).toHaveBeenLastCalledWith({ place: "pitch", playerId: "a" }, { place: "zone", zone: "out" });
  });

  test("the custom rule receives slot and zone targets and can refuse them", () => {
    const onDrop = vi.fn();
    const accepts = vi.fn(() => false);
    render(<Board onDrop={onDrop} accepts={accepts} />);
    dragFrom(A(), screen.getByTestId("slot"));
    expect(accepts).toHaveBeenCalledWith({ place: "pitch", playerId: "a" }, { place: "slot", slotId: "fwd-1" });
    dragFrom(A(), screen.getByTestId("out-zone"));
    expect(accepts).toHaveBeenLastCalledWith({ place: "pitch", playerId: "a" }, { place: "zone", zone: "out" });
    expect(onDrop).not.toHaveBeenCalled();
  });

  test("1.8 regression: the default rule rejects a free slot, a zone and an out magnet, on either side", () => {
    const onDrop = vi.fn();
    render(<Board onDrop={onDrop} />);
    dragFrom(A(), screen.getByTestId("slot"));
    dragFrom(B(), screen.getByTestId("slot"));
    dragFrom(A(), screen.getByTestId("bench-zone"));
    dragFrom(A(), screen.getByTestId("out-zone"));
    dragFrom(A(), O());
    dragFrom(O(), B());
    dragFrom(O(), A());
    expect(onDrop).not.toHaveBeenCalled();
  });

  test("1.8 regression: the default rule still accepts a magnet of the other side", () => {
    const onDrop = vi.fn();
    render(<Board onDrop={onDrop} />);
    dragFrom(A(), B());
    expect(onDrop).toHaveBeenCalledWith({ place: "pitch", playerId: "a" }, { place: "bench", playerId: "b" });
  });
});
