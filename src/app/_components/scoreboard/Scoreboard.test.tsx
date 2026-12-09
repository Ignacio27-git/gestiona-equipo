import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";

import { Scoreboard } from "@/app/_components/scoreboard/Scoreboard";

const props = {
  home: { name: "CD Vega", goals: 2 },
  away: { name: "Atlético Sierra", goals: 1 },
};

test("is a group named «Marcador»", () => {
  render(<Scoreboard {...props} />);
  expect(screen.getByRole("group", { name: "Marcador" })).toBeInTheDocument();
});

test("shows both team names and the goals joined by an en dash", () => {
  render(<Scoreboard {...props} />);
  const group = screen.getByRole("group", { name: "Marcador" });

  expect(within(group).getByText("CD Vega")).toBeInTheDocument();
  expect(within(group).getByText("Atlético Sierra")).toBeInTheDocument();
  expect(within(group).getByText("2–1")).toBeInTheDocument();
});

test("the goals use the headline type role", () => {
  render(<Scoreboard {...props} />);
  expect(screen.getByText("2–1")).toHaveClass("type-headline");
});
