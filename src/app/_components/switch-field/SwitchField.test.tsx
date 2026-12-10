import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SwitchField } from "@/app/_components/switch-field/SwitchField";

describe("SwitchField", () => {
  it("is a switch named by its visible label, off unless told otherwise", () => {
    render(<SwitchField label="Se puede volver a entrar" name="reentry" />);

    const toggle = screen.getByRole("switch", { name: "Se puede volver a entrar" });
    expect(toggle).toHaveAttribute("name", "reentry");
    expect(toggle).not.toBeChecked();
  });

  it("starts on when asked to and toggles with a click on its label", () => {
    render(<SwitchField label="Se puede volver a entrar" name="reentry" defaultChecked />);

    const toggle = screen.getByRole("switch", { name: "Se puede volver a entrar" });
    expect(toggle).toBeChecked();
    fireEvent.click(screen.getByText("Se puede volver a entrar"));
    expect(toggle).not.toBeChecked();
  });

  it("describes itself with a hint", () => {
    render(<SwitchField label="Reentrada" name="reentry" hint="Quien sale puede volver." />);

    expect(screen.getByRole("switch", { name: "Reentrada" })).toHaveAccessibleDescription("Quien sale puede volver.");
  });
});
