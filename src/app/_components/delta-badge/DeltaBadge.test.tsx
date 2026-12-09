import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { DeltaBadge, formatDelta } from "@/app/_components/delta-badge/DeltaBadge";

describe("formatDelta", () => {
  test("signs positive values with a plus", () => {
    expect(formatDelta(3)).toBe("+3");
  });

  test("shows zero without a sign", () => {
    expect(formatDelta(0)).toBe("0");
  });

  test("uses the real minus sign U+2212 for negative values", () => {
    expect(formatDelta(-4)).toBe("−4");
    expect(formatDelta(-4)).not.toContain("-");
  });
});

describe("DeltaBadge", () => {
  test.each([
    [3, "+3"],
    [0, "0"],
    [-4, "−4"],
  ])("shows sign and value for %i", (delta, text) => {
    render(<DeltaBadge delta={delta} owed={false} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  test("owed adds a text marker and the marker fill, not colour alone", () => {
    render(<DeltaBadge delta={-4} owed />);

    expect(screen.getByText("necesita minutos")).toBeInTheDocument();
    expect(screen.getByText("−4").closest("[data-owed]")).toHaveClass("bg-marker");
  });

  test("not owed has no marker text and the board fill", () => {
    const { container } = render(<DeltaBadge delta={1} owed={false} />);

    expect(screen.queryByText("necesita minutos")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("bg-board");
    expect(container.firstElementChild).not.toHaveAttribute("data-owed");
  });
});
