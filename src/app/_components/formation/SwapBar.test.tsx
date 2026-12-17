import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { SwapBar } from "@/app/_components/formation/SwapBar";

const base = { firstName: "Marta", secondName: "Lola" } as const;

describe("SwapBar", () => {
  test("is a named group with both players and the two buttons (S6.1)", () => {
    render(<SwapBar {...base} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const bar = screen.getByRole("group", { name: "Confirmar el intercambio" });
    expect(within(bar).getByText("Marta")).toBeInTheDocument();
    expect(within(bar).getByText("Lola")).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Intercambiar" })).toBeInTheDocument();
  });

  test("shows the arrow between the names but reads «intercambia con» to assistive tech", () => {
    render(<SwapBar {...base} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText("↔")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText(/intercambia con/)).toBeInTheDocument();
    expect(screen.getByRole("group")).toHaveTextContent("Marta ↔ intercambia con Lola");
  });

  test("«Intercambiar» takes the focus so Enter or Space confirms from the keyboard (S6.1)", () => {
    render(<SwapBar {...base} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Intercambiar" })).toHaveFocus();
  });

  test("a form that is still being typed in can keep the focus", () => {
    render(<SwapBar {...base} focusOnReady={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Intercambiar" })).not.toHaveFocus();
  });

  test("«Intercambiar» confirms once and «Cancelar» cancels (S6.2)", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<SwapBar {...base} onConfirm={onConfirm} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("button", { name: "Intercambiar" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test("disabled blocks the confirmation but never the cancel", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<SwapBar {...base} disabled onConfirm={onConfirm} onCancel={onCancel} />);

    const confirm = screen.getByRole("button", { name: "Intercambiar" });
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("the confirm is the primary action and does not use the marker token", () => {
    render(<SwapBar {...base} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Intercambiar" })).toHaveAttribute("data-tone", "primary");
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveAttribute("data-tone", "outline");
    expect(document.body.innerHTML).not.toMatch(/marker/);
  });
});
