import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { Magnet } from "@/app/_components/magnet/Magnet";

const base = {
  place: "pitch",
  number: 10,
  name: "Álex P.",
  minutes: 12,
  delta: -4,
  owed: false,
  goalkeeper: false,
} as const;

describe("Magnet", () => {
  test("pitch and bench expose a distinct place and accessible label", () => {
    const { rerender } = render(<Magnet {...base} place="pitch" />);
    const pitch = screen.getByRole("button");
    expect(pitch).toHaveAttribute("data-place", "pitch");
    expect(pitch).toHaveAccessibleName(/en el campo/);
    const pitchName = pitch.getAttribute("aria-label");

    rerender(<Magnet {...base} place="bench" />);
    const bench = screen.getByRole("button");
    expect(bench).toHaveAttribute("data-place", "bench");
    expect(bench).toHaveAccessibleName(/en el banquillo/);
    expect(bench.getAttribute("aria-label")).not.toBe(pitchName);
  });

  test("the «out» place is the editor's «No viene» magnet: its own place and spoken label", () => {
    render(<Magnet {...base} place="out" playerId="o" />);
    const out = screen.getByRole("button");
    expect(out).toHaveAttribute("data-place", "out");
    expect(out).toHaveAttribute("data-player-id", "o");
    expect(out).toHaveAccessibleName("Álex P., dorsal 10, 12 minutos, le faltan 4, no viene");
  });

  test("an optional note (a guest) is spoken before the place", () => {
    render(<Magnet {...base} note="invitado" />);
    expect(screen.getByRole("button")).toHaveAccessibleName("Álex P., dorsal 10, 12 minutos, le faltan 4, invitado, en el campo");
  });

  test("the label reads the player, dorsal, minutes and delta in Spanish", () => {
    render(<Magnet {...base} />);
    expect(screen.getByRole("button")).toHaveAccessibleName(
      "Álex P., dorsal 10, 12 minutos, le faltan 4, en el campo",
    );
  });

  test.each([
    [3, "lleva 3 de más"],
    [0, "en su reparto"],
  ])("a delta of %i reads «%s»", (delta, text) => {
    render(<Magnet {...base} delta={delta} />);
    expect(screen.getByRole("button")).toHaveAccessibleName(new RegExp(text));
  });

  test("shows the dorsal, the minutes and the name", () => {
    render(<Magnet {...base} />);
    expect(screen.getByText("10")).toHaveClass("type-magnet-number");
    expect(screen.getByText("12'")).toBeInTheDocument();
    expect(screen.getByText("Álex P.")).toHaveClass("magnet-name");
  });

  test("the minutes use the large type role that keeps AAA as large text", () => {
    render(<Magnet {...base} />);
    expect(screen.getByText("12'")).toHaveClass("type-magnet-minutes");
  });

  test("aria-pressed mirrors selected", () => {
    const { rerender } = render(<Magnet {...base} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");

    rerender(<Magnet {...base} selected />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });

  test("a goalkeeper shows a visible «PT» text mark; a field player does not", () => {
    const { rerender } = render(<Magnet {...base} goalkeeper />);
    expect(screen.getByText("PT")).toBeVisible();
    expect(screen.getByRole("button")).toHaveAttribute("data-gk");
    expect(screen.getByRole("button")).toHaveAccessibleName(/portero/);

    rerender(<Magnet {...base} goalkeeper={false} />);
    expect(screen.queryByText("PT")).not.toBeInTheDocument();
    expect(screen.getByRole("button")).not.toHaveAttribute("data-gk");
  });

  test("owed adds the marker only when true", () => {
    const { rerender } = render(<Magnet {...base} owed={false} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("data-owed");
    expect(screen.getByRole("button")).not.toHaveAccessibleName(/necesita minutos/);

    rerender(<Magnet {...base} owed />);
    expect(screen.getByRole("button")).toHaveAttribute("data-owed");
    expect(screen.getByRole("button")).toHaveAccessibleName(/necesita minutos/);
  });

  test("shows the delta badge with the real minus sign", () => {
    render(<Magnet {...base} />);
    expect(screen.getByText("−4")).toBeInTheDocument();
  });

  test("calls onPress", () => {
    const onPress = vi.fn();
    render(<Magnet {...base} onPress={onPress} />);

    fireEvent.click(screen.getByRole("button"));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test("a guest or player without a shirt number shows a dash and reads «sin dorsal»", () => {
    render(<Magnet {...base} number={null} />);
    expect(screen.getByText("–")).toHaveClass("type-magnet-number");
    expect(screen.getByRole("button")).toHaveAccessibleName("Álex P., sin dorsal, 12 minutos, le faltan 4, en el campo");
  });

  test("bare drops the minutes, the delta badge and their words from the label (nothing has been played yet)", () => {
    const { container, rerender } = render(<Magnet {...base} bare />);
    expect(container.querySelector(".magnet-minutes")).toBeNull();
    expect(container.querySelector(".magnet-delta")).toBeNull();
    expect(screen.getByRole("button")).toHaveAccessibleName("Álex P., dorsal 10, en el campo");
    rerender(<Magnet {...base} />);
    expect(container.querySelector(".magnet-minutes")).toHaveTextContent("12'");
    expect(screen.getByRole("button")).toHaveAccessibleName(/12 minutos, le faltan 4/);
  });

  test("a shirt number of 0 is a real dorsal, not a missing one", () => {
    render(<Magnet {...base} number={0} />);
    expect(screen.getByText("0")).toHaveClass("type-magnet-number");
    expect(screen.getByRole("button")).toHaveAccessibleName(/dorsal 0/);
  });

  test("playerId is exposed as a data attribute so a drag can find the magnet under the pointer", () => {
    const { rerender } = render(<Magnet {...base} playerId="p-1" />);
    expect(screen.getByRole("button")).toHaveAttribute("data-player-id", "p-1");
    rerender(<Magnet {...base} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("data-player-id");
  });

  test("dense marks the magnet for crowded pitches and is absent otherwise", () => {
    const { rerender } = render(<Magnet {...base} dense />);
    expect(screen.getByRole("button")).toHaveAttribute("data-density", "dense");

    rerender(<Magnet {...base} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("data-density");

    rerender(<Magnet {...base} dense={false} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("data-density");
  });

  test("minutes and name carry the hooks the narrow-pitch container query shrinks, dense or not", () => {
    const { rerender } = render(<Magnet {...base} dense />);
    expect(screen.getByText("12'")).toHaveClass("magnet-minutes", "type-magnet-minutes");
    expect(screen.getByText("Álex P.")).toHaveClass("magnet-name", "type-name");

    rerender(<Magnet {...base} />);
    expect(screen.getByText("12'")).toHaveClass("magnet-minutes", "type-magnet-minutes");
    expect(screen.getByText("Álex P.")).toHaveClass("magnet-name", "type-name");
  });

  test("candidate flags a possible swap partner and is absent otherwise", () => {
    const { rerender } = render(<Magnet {...base} candidate />);
    expect(screen.getByRole("button")).toHaveAttribute("data-candidate");

    rerender(<Magnet {...base} />);
    expect(screen.getByRole("button")).not.toHaveAttribute("data-candidate");
  });

  test("dense and candidate keep the place, player id and pressed locators unchanged", () => {
    render(<Magnet {...base} playerId="p-9" dense candidate selected />);
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("data-place", "pitch");
    expect(button).toHaveAttribute("data-player-id", "p-9");
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAccessibleName("Álex P., dorsal 10, 12 minutos, le faltan 4, en el campo");
  });
});
