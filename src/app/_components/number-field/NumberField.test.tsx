import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { NumberField } from "@/app/_components/number-field/NumberField";

describe("NumberField", () => {
  it("is a visibly labelled numeric input that opens the numeric keypad", () => {
    render(<NumberField label="Dorsal" name="number" defaultValue="7" />);

    const input = screen.getByLabelText("Dorsal");
    expect(input).toHaveAttribute("name", "number");
    expect(input).toHaveAttribute("inputmode", "numeric");
    expect(input).toHaveValue("7");
    expect(input).not.toBeRequired();
  });

  it("can be required, empty by default and describe itself with a hint", () => {
    render(<NumberField label="Periodos" name="periods" required hint="Entre 1 y 4." />);

    const input = screen.getByLabelText("Periodos");
    expect(input).toBeRequired();
    expect(input).toHaveValue("");
    expect(input).toHaveAccessibleDescription("Entre 1 y 4.");
  });

  it("keeps two fields apart by their labels", () => {
    render(
      <>
        <NumberField label="Periodos" name="periods" />
        <NumberField label="Minutos" name="minutes" />
      </>,
    );

    expect(screen.getByLabelText("Periodos")).toHaveAttribute("name", "periods");
    expect(screen.getByLabelText("Minutos")).toHaveAttribute("name", "minutes");
  });
});
