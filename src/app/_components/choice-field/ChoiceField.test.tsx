import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChoiceField } from "@/app/_components/choice-field/ChoiceField";

const OPTIONS = [
  { id: "F7", label: "Fútbol 7 · 2 × 30 min" },
  { id: "F11", label: "Fútbol 11 · 2 × 45 min" },
];

describe("ChoiceField", () => {
  it("offers every option as a radio of the same group, inside a labelled fieldset", () => {
    render(<ChoiceField name="preset" legend="Formato" options={OPTIONS} />);

    const group = screen.getByRole("group", { name: "Formato" });
    expect(group).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => (radio as HTMLInputElement).value)).toEqual(["F7", "F11"]);
    expect(radios.every((radio) => (radio as HTMLInputElement).name === "preset")).toBe(true);
    expect(screen.getByLabelText("Fútbol 11 · 2 × 45 min")).toBeInTheDocument();
  });

  it("selects the first option unless another one is chosen", () => {
    const { unmount } = render(<ChoiceField name="preset" legend="Formato" options={OPTIONS} />);
    expect(screen.getByLabelText("Fútbol 7 · 2 × 30 min")).toBeChecked();
    unmount();

    render(<ChoiceField name="preset" legend="Formato" options={OPTIONS} defaultValue="F11" />);
    expect(screen.getByLabelText("Fútbol 11 · 2 × 45 min")).toBeChecked();
    expect(screen.getByLabelText("Fútbol 7 · 2 × 30 min")).not.toBeChecked();
  });

  it("can offer an empty choice such as no position", () => {
    render(
      <ChoiceField
        name="position"
        legend="Posición"
        options={[
          { id: "", label: "Sin posición" },
          { id: "GK", label: "Portero" },
        ]}
        defaultValue=""
      />,
    );

    expect(screen.getByLabelText("Sin posición")).toBeChecked();
    expect((screen.getByLabelText("Sin posición") as HTMLInputElement).value).toBe("");
    expect(screen.getByLabelText("Portero")).not.toBeChecked();
  });
});
