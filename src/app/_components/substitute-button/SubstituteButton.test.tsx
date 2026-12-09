import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { SubstituteButton } from "@/app/_components/substitute-button/SubstituteButton";

describe("SubstituteButton", () => {
  test("always reads «Cambio», armed or not", () => {
    const { rerender } = render(<SubstituteButton armed={false} />);
    expect(screen.getByRole("button", { name: "Cambio" })).toBeInTheDocument();

    rerender(<SubstituteButton armed />);
    expect(screen.getByRole("button", { name: "Cambio" })).toBeInTheDocument();
    expect(screen.queryByText("Cancelar")).not.toBeInTheDocument();
  });

  test("armed only toggles aria-pressed and a data attribute", () => {
    const { rerender } = render(<SubstituteButton armed={false} />);
    const idle = screen.getByRole("button");
    expect(idle).toHaveAttribute("aria-pressed", "false");
    expect(idle).not.toHaveAttribute("data-armed");

    rerender(<SubstituteButton armed />);
    const armed = screen.getByRole("button");
    expect(armed).toHaveAttribute("aria-pressed", "true");
    expect(armed).toHaveAttribute("data-armed");
  });

  test("is at least 64px by 64px", () => {
    render(<SubstituteButton armed={false} />);
    expect(screen.getByRole("button")).toHaveClass("min-h-16", "min-w-16");
  });

  test("calls onPress", () => {
    const onPress = vi.fn();
    render(<SubstituteButton armed={false} onPress={onPress} />);

    fireEvent.click(screen.getByRole("button", { name: "Cambio" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
