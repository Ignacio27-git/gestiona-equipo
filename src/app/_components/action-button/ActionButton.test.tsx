import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { ActionButton } from "@/app/_components/action-button/ActionButton";

describe("ActionButton", () => {
  test("renders a named button and calls onPress", () => {
    const onPress = vi.fn();
    render(<ActionButton tone="magnet" label="Gol" onPress={onPress} />);

    fireEvent.click(screen.getByRole("button", { name: "Gol" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test.each(["magnet", "outline", "primary"] as const)("exposes the %s tone", (tone) => {
    render(<ActionButton tone={tone} label="Acción" />);
    expect(screen.getByRole("button")).toHaveAttribute("data-tone", tone);
  });

  test("is at least 64px tall and wide", () => {
    render(<ActionButton tone="primary" label="Acción" />);
    const button = screen.getByRole("button");
    expect(button).toHaveClass("min-h-16", "min-w-16");
  });

  test("keeps its label clear of the outline when sized to its text (hug): 12px of side padding", () => {
    render(<ActionButton tone="outline" label="Recuperar" hug />);
    expect(screen.getByRole("button", { name: "Recuperar" })).toHaveClass("px-3");
  });

  test("keeps the tight side padding of the thumb bar unless it hugs its text, so Gol rival fits on one line", () => {
    render(<ActionButton tone="outline" label="Gol rival" />);
    expect(screen.getByRole("button", { name: "Gol rival" })).not.toHaveClass("px-3");
  });

  test("renders an optional icon before the label, hidden from assistive tech", () => {
    const { container } = render(<ActionButton tone="magnet" label="Gol" icon="ball" />);
    const svg = container.querySelector("svg");

    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: "Gol" })).toBeInTheDocument();
  });

  test("renders aria-pressed only when pressed is defined", () => {
    const { rerender } = render(<ActionButton tone="primary" label="A" />);
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-pressed");

    rerender(<ActionButton tone="primary" label="A" pressed={false} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");

    rerender(<ActionButton tone="primary" label="A" pressed />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });

  test("a disabled button does not call onPress and is marked disabled", () => {
    const onPress = vi.fn();
    render(<ActionButton tone="magnet" label="Gol" disabled onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Gol" });

    fireEvent.click(button);

    expect(onPress).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-disabled", "true");
  });

  test("is a plain button that never submits a form", () => {
    render(<ActionButton tone="outline" label="Gol rival" />);
    expect(screen.getByRole("button")).toHaveAttribute("type", "button");
  });

  test("is a plain button by default and a submit button inside a form when asked", () => {
    const { rerender } = render(<ActionButton tone="primary" label="Enviar" />);
    expect(screen.getByRole("button", { name: "Enviar" })).toHaveAttribute("type", "button");

    rerender(
      <form aria-label="Formulario">
        <ActionButton tone="primary" label="Enviar" submit />
      </form>,
    );
    expect(screen.getByRole("button", { name: "Enviar" })).toHaveAttribute("type", "submit");
  });

  test("can be named for assistive technology beyond its visible label, e.g. one Recuperar per player", () => {
    render(<ActionButton tone="outline" label="Recuperar" ariaLabel="Recuperar a Paula" />);
    expect(screen.getByRole("button", { name: "Recuperar a Paula" })).toHaveTextContent("Recuperar");
    expect(screen.queryByRole("button", { name: "Recuperar" })).toBeNull();
  });
});
