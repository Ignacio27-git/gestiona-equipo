import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FamilyCalendar } from "@/app/familias/[token]/_components/FamilyCalendar";
import type { FamilyCalendarMatch } from "@/application/family/family-calendar";

const match = (overrides: Partial<FamilyCalendarMatch> & { id: string }): FamilyCalendarMatch => ({
  date: "2026-12-28",
  kickoffAt: Date.parse("2026-12-28T10:00:00Z"),
  opponent: "Rival CF",
  isHome: true,
  round: 7,
  competition: "4ª Andaluza",
  result: null,
  ...overrides,
});

const section = (name: string) => screen.getByRole("region", { name });

describe("FamilyCalendar", () => {
  it("heads the page with the team name and shows Próximos and Jugados (S-FC-1)", () => {
    render(
      <FamilyCalendar
        view={{
          teamName: "Benjamín A",
          upcoming: [match({ id: "1" })],
          played: [match({ id: "2", date: "2026-12-10", kickoffAt: Date.parse("2026-12-10T10:00:00Z") })],
          goals: [],
        }}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Benjamín A" })).toBeInTheDocument();
    expect(within(section("Próximos")).getAllByRole("listitem")).toHaveLength(1);
    expect(within(section("Jugados")).getAllByRole("listitem")).toHaveLength(1);
  });

  it("keeps each section in the order it was given (S-FC-2)", () => {
    render(
      <FamilyCalendar
        view={{
          teamName: "T",
          upcoming: [match({ id: "1", opponent: "Primero" }), match({ id: "2", opponent: "Segundo", date: "2027-01-05" })],
          played: [match({ id: "3", opponent: "Reciente" }), match({ id: "4", opponent: "Antiguo" })],
          goals: [],
        }}
      />,
    );

    const upcoming = within(section("Próximos")).getAllByRole("listitem");
    expect(upcoming[0]).toHaveTextContent("Primero");
    expect(upcoming[1]).toHaveTextContent("Segundo");
    const played = within(section("Jugados")).getAllByRole("listitem");
    expect(played[0]).toHaveTextContent("Reciente");
    expect(played[1]).toHaveTextContent("Antiguo");
  });

  it("shows date, Madrid time, opponent, home indicator, round and competition (S-FC-4)", () => {
    render(<FamilyCalendar view={{ teamName: "T", upcoming: [match({ id: "1" })], played: [], goals: [] }} />);

    const row = within(section("Próximos")).getByRole("listitem");
    expect(row).toHaveTextContent("lun, 28 dic · 11:00");
    expect(row).toHaveTextContent("Rival CF");
    expect(row).toHaveTextContent("Local");
    expect(row).toHaveTextContent("Jornada 7");
    expect(row).toHaveTextContent("4ª Andaluza");
  });

  it("shows «Hora por confirmar» for an unknown kickoff and «Visitante» away, without round or competition (S-FC-3)", () => {
    render(
      <FamilyCalendar
        view={{
          teamName: "T",
          upcoming: [match({ id: "1", kickoffAt: null, isHome: false, round: null, competition: null, opponent: "Otro FC" })],
          played: [],
          goals: [],
        }}
      />,
    );

    const row = within(section("Próximos")).getByRole("listitem");
    expect(row).toHaveTextContent("lun, 28 dic · Hora por confirmar");
    expect(row).toHaveTextContent("Visitante");
    expect(row).not.toHaveTextContent("Jornada");
    expect(row).not.toHaveTextContent("Local");
  });

  it("explains an empty section instead of showing an empty list (S-FC-13)", () => {
    render(<FamilyCalendar view={{ teamName: "T", upcoming: [], played: [], goals: [] }} />);

    expect(within(section("Próximos")).getByText("No hay partidos próximos.")).toBeInTheDocument();
    expect(within(section("Jugados")).getByText("Todavía no se ha jugado ningún partido.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("renders nothing beyond the whitelisted fields: no internal id, no score (S-FC-6)", () => {
    const { container } = render(<FamilyCalendar view={{ teamName: "T", upcoming: [match({ id: "secret-id-123" })], played: [], goals: [] }} />);

    expect(container.innerHTML).not.toContain("secret-id-123");
    expect(container.querySelector("a, button, input")).toBeNull();
  });
});
