import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LimitField } from "@/app/_components/limit-field/LimitField";

describe("LimitField", () => {
  it("offers the three states of the substitution limit as radios of one group", () => {
    render(<LimitField legend="Límite de cambios" name="limit" maxName="limitMax" defaultKind="unlimited" />);

    const group = screen.getByRole("group", { name: "Límite de cambios" });
    expect(group).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => (radio as HTMLInputElement).value)).toEqual(["unlimited", "limited", "unset"]);
    expect(radios.every((radio) => (radio as HTMLInputElement).name === "limit")).toBe(true);
    expect(screen.getByLabelText("Sin límite")).toBeChecked();
    expect(screen.getByLabelText("Limitado")).not.toBeChecked();
    expect(screen.getByLabelText("Sin decidir")).not.toBeChecked();
  });

  it("checks the given state and carries the maximum in its own numeric field", () => {
    render(<LimitField legend="Límite de cambios" name="limit" maxName="limitMax" defaultKind="limited" defaultMax="5" />);

    expect(screen.getByLabelText("Limitado")).toBeChecked();
    const max = screen.getByLabelText("Máximo de cambios");
    expect(max).toHaveAttribute("name", "limitMax");
    expect(max).toHaveAttribute("inputmode", "numeric");
    expect(max).toHaveValue("5");
  });

  it("starts with an empty maximum when the limit is not set", () => {
    render(<LimitField legend="Límite de cambios" name="limit" maxName="limitMax" defaultKind="unset" />);

    expect(screen.getByLabelText("Sin decidir")).toBeChecked();
    expect(screen.getByLabelText("Máximo de cambios")).toHaveValue("");
  });
});
