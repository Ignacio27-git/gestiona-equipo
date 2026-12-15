import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { FormationSelect } from "@/app/_components/formation/FormationSelect";
import { formationsFor } from "@/application/team/presentation";

describe("FormationSelect", () => {
  test.each([7, 8, 11] as const)("lists the formations of %i players in catalog order (S3.1)", (count) => {
    const list = formationsFor(count);
    render(<FormationSelect playersOnField={count} value={list[0]!.id} onChange={vi.fn()} />);
    const options = within(screen.getByRole("combobox")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(list.map((formation) => formation.name));
    expect(options.map((option) => option.getAttribute("value"))).toEqual(list.map((formation) => formation.id));
  });

  test("the current formation is the selected option", () => {
    render(<FormationSelect playersOnField={11} value="f11-4-3-3" onChange={vi.fn()} />);
    expect(screen.getByRole("combobox")).toHaveValue("f11-4-3-3");
  });

  test("choosing an option reports its formation id (S3.2)", () => {
    const onChange = vi.fn();
    render(<FormationSelect playersOnField={11} value="f11-4-4-2" onChange={onChange} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "f11-3-5-2" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("f11-3-5-2");
  });

  test("is reachable by its default visible label «Formación» (S3.3)", () => {
    render(<FormationSelect playersOnField={7} value="f7-3-2-1" onChange={vi.fn()} />);
    expect(screen.getByRole("combobox", { name: "Formación" })).toBeVisible();
    expect(screen.getByText("Formación")).toBeVisible();
  });

  test("accepts another label", () => {
    render(<FormationSelect playersOnField={7} value="f7-3-2-1" label="Táctica" onChange={vi.fn()} />);
    expect(screen.getByRole("combobox", { name: "Táctica" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Formación" })).not.toBeInTheDocument();
  });

  test("disabled blocks the choice", () => {
    render(<FormationSelect playersOnField={8} value="f8-3-3-1" disabled onChange={vi.fn()} />);
    expect(screen.getByRole("combobox", { name: "Formación" })).toBeDisabled();
  });

  test("an unsupported player count lists no options instead of throwing", () => {
    render(<FormationSelect playersOnField={9} value="x" onChange={vi.fn()} />);
    expect(within(screen.getByRole("combobox")).queryAllByRole("option")).toHaveLength(0);
  });
});
