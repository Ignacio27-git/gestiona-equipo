import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/alineacion/actions", () => ({ addGuestAction: vi.fn() }));

import { GuestForm } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/GuestForm";

describe("GuestForm", () => {
  test("asks only for a name and an optional shirt number (minors rule)", () => {
    render(<GuestForm teamId="t1" matchId="m1" />);
    expect(screen.getByLabelText("Nombre del invitado")).toBeRequired();
    expect(screen.getByLabelText(/Dorsal/)).not.toBeRequired();
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
  });

  test("carries the ids of the route as hidden fields, and nothing else", () => {
    const { container } = render(<GuestForm teamId="t1" matchId="m1" />);
    const hidden = [...container.querySelectorAll<HTMLInputElement>("input[type=hidden]")].map((input) => [input.name, input.value]);
    expect(hidden).toEqual([
      ["teamId", "t1"],
      ["matchId", "m1"],
    ]);
  });

  test("submits with a labelled button", () => {
    render(<GuestForm teamId="t1" matchId="m1" />);
    expect(screen.getByRole("button", { name: "Añadir invitado" })).toHaveAttribute("type", "submit");
  });

  test("explains that guests are fixed once the match starts", () => {
    render(<GuestForm teamId="t1" matchId="m1" />);
    expect(screen.getByText(/Después de empezar el partido no se pueden cambiar/)).toBeInTheDocument();
  });
});
