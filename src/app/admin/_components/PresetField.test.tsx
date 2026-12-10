import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PresetField } from "@/app/admin/_components/PresetField";

const OPTIONS = [
  { id: "F7", label: "Fútbol 7 · 2 × 30 min" },
  { id: "F11", label: "Fútbol 11 · 2 × 45 min" },
];

describe("PresetField", () => {
  it("offers every option as a radio of the same group, inside a labelled fieldset", () => {
    render(<PresetField name="preset" legend="Formato" options={OPTIONS} />);

    const group = screen.getByRole("group", { name: "Formato" });
    expect(group).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => (radio as HTMLInputElement).value)).toEqual(["F7", "F11"]);
    expect(radios.every((radio) => (radio as HTMLInputElement).name === "preset")).toBe(true);
    expect(screen.getByLabelText("Fútbol 11 · 2 × 45 min")).toBeInTheDocument();
  });

  it("selects the first option unless another one is chosen", () => {
    const { unmount } = render(<PresetField name="preset" legend="Formato" options={OPTIONS} />);
    expect(screen.getByLabelText("Fútbol 7 · 2 × 30 min")).toBeChecked();
    unmount();

    render(<PresetField name="preset" legend="Formato" options={OPTIONS} defaultValue="F11" />);
    expect(screen.getByLabelText("Fútbol 11 · 2 × 45 min")).toBeChecked();
    expect(screen.getByLabelText("Fútbol 7 · 2 × 30 min")).not.toBeChecked();
  });
});
