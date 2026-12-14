import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TeamList } from "@/app/equipos/_components/TeamList";
import type { TeamSummary } from "@/application/access/team-summary";

// The UI may not import domain values, so the fixtures spell the formats out.
const F7: TeamSummary["format"] = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 30,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};
const F11: TeamSummary["format"] = {
  playersOnField: 11,
  periods: 2,
  periodMinutes: 45,
  substitutions: { reentry: false, maxSubstitutions: { kind: "unset" } },
};

describe("TeamList", () => {
  it("lists every team by name with its format", () => {
    render(
      <TeamList
        teams={[
          { id: "t1", name: "Benjamín A", format: F7 },
          { id: "t2", name: "Alevín B", format: F11 },
        ]}
      />,
    );

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText("Benjamín A")).toBeInTheDocument();
    expect(within(items[0]!).getByText("Fútbol 7 · 2 × 30 min")).toBeInTheDocument();
    expect(within(items[1]!).getByText("Alevín B")).toBeInTheDocument();
    expect(within(items[1]!).getByText("Fútbol 11 · 2 × 45 min")).toBeInTheDocument();
  });

  it("links every team to its management page", () => {
    render(
      <TeamList
        teams={[
          { id: "t1", name: "Benjamín A", format: F7 },
          { id: "t2", name: "Alevín B", format: F11 },
        ]}
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/equipos/t1", "/equipos/t2"]);
    expect(within(links[1]!).getByText("Alevín B")).toBeInTheDocument();
  });

  it("explains the empty state and what to do (S-TA-17)", () => {
    render(<TeamList teams={[]} />);

    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("Todavía no tienes equipos")).toBeInTheDocument();
    expect(screen.getByText("Pide al administrador del club que te asigne a un equipo.")).toBeInTheDocument();
  });
});
