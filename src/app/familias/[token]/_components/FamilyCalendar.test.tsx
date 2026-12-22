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

  it("shows the score of a finished match with the home team first, oriented by is_home (S-FG-1)", () => {
    render(
      <FamilyCalendar
        view={{
          teamName: "Benjamín A",
          upcoming: [],
          played: [
            match({ id: "1", opponent: "Rival CF", isHome: true, result: { kind: "score", home: 3, away: 1 } }),
            match({ id: "2", opponent: "Otro FC", isHome: false, result: { kind: "score", home: 2, away: 0 } }),
          ],
          goals: [],
        }}
      />,
    );

    const [home, away] = within(section("Jugados")).getAllByRole("listitem");
    expect(home).toHaveTextContent("Resultado: Benjamín A 3, Rival CF 1");
    expect(away).toHaveTextContent("Resultado: Otro FC 2, Benjamín A 0");
    expect(home).not.toHaveTextContent("Resultado pendiente");
  });

  it("draws the score as a two-row scoreboard, home on top, name on the left and goals on the right (S-FG-1)", () => {
    render(
      <FamilyCalendar
        view={{
          teamName: "Benjamín A",
          upcoming: [],
          played: [match({ id: "1", opponent: "Rival CF", isHome: false, result: { kind: "score", home: 2, away: 1 } })],
          goals: [],
        }}
      />,
    );

    const item = within(section("Jugados")).getByRole("listitem");
    const rows = Array.from(item.querySelectorAll("[data-side]"));
    expect(rows.map((row) => row.getAttribute("data-side"))).toEqual(["home", "away"]);
    expect(rows.map((row) => row.children[0]?.textContent)).toEqual(["Rival CF", "Benjamín A"]);
    expect(rows.map((row) => row.children[1]?.textContent)).toEqual(["2", "1"]);
    // The visual board is hidden from assistive technology: the sentence above reads the result in order, once.
    expect(item.querySelector("[data-side]")?.closest("[aria-hidden='true']")).not.toBeNull();
    expect(screen.getAllByText("Resultado: Rival CF 2, Benjamín A 1")).toHaveLength(1);
  });

  it("says «Resultado pendiente», with no score, for a played match whose result is not known (S-FG-2)", () => {
    render(
      <FamilyCalendar
        view={{
          teamName: "Benjamín A",
          upcoming: [],
          played: [match({ id: "1", result: { kind: "pending" } }), match({ id: "2", opponent: "Con marcador", result: { kind: "score", home: 0, away: 0 } })],
          goals: [],
        }}
      />,
    );

    const [pending, scored] = within(section("Jugados")).getAllByRole("listitem");
    expect(pending).toHaveTextContent("Resultado pendiente");
    expect(pending?.querySelector("[data-side]")).toBeNull();
    expect(scored).toHaveTextContent("Resultado: Benjamín A 0, Con marcador 0");
    expect(scored).not.toHaveTextContent("Resultado pendiente");
  });

  it("shows no result for an upcoming match", () => {
    render(<FamilyCalendar view={{ teamName: "T", upcoming: [match({ id: "1" })], played: [], goals: [] }} />);

    const row = within(section("Próximos")).getByRole("listitem");
    expect(row).not.toHaveTextContent("Resultado pendiente");
    expect(row.querySelector("[data-side]")).toBeNull();
  });

  it("lists the season goals in the order given: squad with zeros, archived scorer without marker, guest marked (S-FG-7..10)", () => {
    render(
      <FamilyCalendar
        view={{
          teamName: "T",
          upcoming: [],
          played: [],
          goals: [
            { name: "Lucía Pérez", numbers: [7, 10], goals: 3, guest: false },
            { name: "Marta Gil", numbers: [], goals: 0, guest: false },
            { name: "Paco Ruiz", numbers: [4], goals: 1, guest: false },
            { name: "Leo", numbers: [], goals: 1, guest: true },
          ],
        }}
      />,
    );

    const goals = within(section("Goles de la temporada")).getAllByRole("listitem");
    expect(goals).toHaveLength(4);
    expect(goals[0]).toHaveTextContent("Lucía Pérez");
    expect(goals[0]).toHaveTextContent("Dorsales 7 / 10");
    expect(goals[2]).toHaveTextContent("Dorsal 4");
    expect(goals[0]).toHaveTextContent("3 goles");
    expect(goals[1]).toHaveTextContent("Marta Gil");
    expect(goals[1]).toHaveTextContent("0 goles");
    expect(goals[2]).toHaveTextContent("Paco Ruiz");
    expect(goals[2]).toHaveTextContent("1 gol");
    expect(goals[2]).not.toHaveTextContent("1 goles");
    expect(goals[2]).not.toHaveTextContent("Invitado");
    expect(goals[3]).toHaveTextContent("Leo");
    expect(goals[3]).toHaveTextContent("Invitado");
    expect(goals[0]).not.toHaveTextContent("Invitado");
  });

  it("explains an empty goals list instead of showing an empty list", () => {
    render(<FamilyCalendar view={{ teamName: "T", upcoming: [], played: [], goals: [] }} />);

    expect(within(section("Goles de la temporada")).getByText("Todavía no hay goles registrados.")).toBeInTheDocument();
  });

  it("shows neither minutes nor a report route, and no internal id (S-FG-15, S-FC-6)", () => {
    const { container } = render(
      <FamilyCalendar
        view={{
          teamName: "T",
          upcoming: [],
          played: [match({ id: "secret-match-id", result: { kind: "score", home: 1, away: 0 } })],
          goals: [{ name: "Lucía Pérez", numbers: [7], goals: 1, guest: false }],
        }}
      />,
    );

    expect(container.innerHTML).not.toContain("secret-match-id");
    expect(container.textContent?.toLowerCase()).not.toMatch(/minut|informe|partidos jugados por/);
    expect(container.querySelector("a, button, input, form")).toBeNull();
  });
});
