import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/partidos/actions", () => ({ saveMatchAction: vi.fn(), archiveMatchAction: vi.fn() }));

import { MatchForm } from "@/app/equipos/[teamId]/partidos/_components/MatchForm";

const FORMAT = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } },
};
const HOME = { id: "k-home", name: "Home" };
const AWAY = { id: "k-away", name: "Away" };
const TEAM = { id: "t1", format: FORMAT, kits: [HOME, AWAY], archivedKits: [{ id: "k-old", name: "Retro" }] };

const MATCH = {
  id: "m1",
  teamId: "t1",
  opponent: "Betis",
  isHome: false,
  kitId: "k-away",
  date: "2026-12-20",
  kickoffAt: Date.parse("2026-12-20T15:00:00Z"),
  round: 7,
  competition: "Liga",
  format: { ...FORMAT, periodMinutes: 20 },
};

describe("MatchForm", () => {
  it("asks for the rival, the venue, the date and the optional rest, with the team format prefilled", () => {
    render(<MatchForm team={{ ...TEAM, kits: [HOME, AWAY] }} />);

    expect(screen.getByLabelText("Rival")).toBeRequired();
    expect(screen.getByLabelText("Rival")).toHaveValue("");
    expect(screen.getByLabelText("Local")).toBeChecked();
    expect(screen.getByLabelText("Visitante")).not.toBeChecked();
    expect(screen.getByLabelText("Fecha")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("Fecha")).toBeRequired();
    expect(screen.getByLabelText("Hora")).toHaveAttribute("type", "time");
    expect(screen.getByLabelText("Hora")).not.toBeRequired();
    expect(screen.getByText("Si todavía no se sabe, déjala vacía y se mostrará «Hora por confirmar».")).toBeInTheDocument();
    expect(screen.getByLabelText("Jornada")).not.toBeRequired();
    expect(screen.getByLabelText("Competición")).not.toBeRequired();
    expect(screen.getByLabelText("Periodos")).toHaveValue("2");
    expect(screen.getByLabelText("Minutos por periodo")).toHaveValue("25");
    expect(screen.getByRole("button", { name: "Añadir partido" })).toHaveAttribute("type", "submit");
    expect(screen.queryByRole("button", { name: "Archivar partido" })).toBeNull();
  });

  it("has no players-on-field control: the team decides it", () => {
    const { container, unmount } = render(<MatchForm team={TEAM} />);

    expect(screen.queryByLabelText("Jugadores en el campo")).toBeNull();
    expect(screen.queryByRole("group", { name: "Jugadores en el campo" })).toBeNull();
    expect(container.querySelector('[name="playersOnField"]')).toBeNull();
    expect(screen.queryByRole("radio", { name: /Fútbol/ })).toBeNull();
    expect(screen.getByLabelText("Periodos")).toHaveValue("2");
    expect(screen.getByLabelText("Minutos por periodo")).toHaveValue("25");
    unmount();

    render(<MatchForm team={TEAM} match={MATCH} />);
    expect(screen.queryByLabelText("Jugadores en el campo")).toBeNull();
  });

  it("preselects the only active kit of the team, and lets the coach clear it (S3.1)", () => {
    render(<MatchForm team={{ ...TEAM, kits: [HOME] }} />);

    expect(screen.getByLabelText("Home")).toBeChecked();
    expect(screen.getByLabelText("Sin equipación")).not.toBeChecked();
  });

  it("preselects nothing with two kits or none, and always offers Sin equipación (S3.2, S3.3)", () => {
    const { unmount } = render(<MatchForm team={TEAM} />);
    expect(screen.getByLabelText("Sin equipación")).toBeChecked();
    expect(screen.getByLabelText("Home")).not.toBeChecked();
    expect(screen.getByLabelText("Away")).not.toBeChecked();
    expect(screen.queryByLabelText("Retro")).toBeNull();
    unmount();

    render(<MatchForm team={{ ...TEAM, kits: [] }} />);
    expect(screen.getByLabelText("Sin equipación")).toBeChecked();
  });

  it("is the edit form of a match: values and snapshot filled in, ids sent, saved as Guardar", () => {
    const { container } = render(<MatchForm team={TEAM} match={MATCH} />);

    expect(screen.getByLabelText("Rival")).toHaveValue("Betis");
    expect(screen.getByLabelText("Visitante")).toBeChecked();
    expect(screen.getByLabelText("Fecha")).toHaveValue("2026-12-20");
    expect(screen.getByLabelText("Hora")).toHaveValue("16:00");
    expect(screen.getByLabelText("Away")).toBeChecked();
    expect(screen.getByLabelText("Jornada")).toHaveValue("7");
    expect(screen.getByLabelText("Competición")).toHaveValue("Liga");
    expect(screen.getByLabelText("Minutos por periodo")).toHaveValue("20");
    expect(container.querySelector('input[name="matchId"]')).toHaveValue("m1");
    expect(container.querySelector('input[name="teamId"]')).toHaveValue("t1");
    expect(screen.getByRole("button", { name: "Guardar partido" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archivar partido" })).toHaveAttribute("type", "submit");
  });

  it("leaves a time to confirm, no round and no kit empty when editing such a match (S3.6)", () => {
    render(<MatchForm team={{ ...TEAM, kits: [HOME] }} match={{ ...MATCH, kickoffAt: null, round: null, competition: null, kitId: null }} />);

    expect(screen.getByLabelText("Hora")).toHaveValue("");
    expect(screen.getByLabelText("Jornada")).toHaveValue("");
    expect(screen.getByLabelText("Competición")).toHaveValue("");
    expect(screen.getByLabelText("Sin equipación")).toBeChecked();
    expect(screen.getByLabelText("Home")).not.toBeChecked();
  });

  it("keeps showing the archived kit a match already has, so saving does not drop it (D-36)", () => {
    render(<MatchForm team={TEAM} match={{ ...MATCH, kitId: "k-old" }} />);

    expect(screen.getByLabelText("Retro")).toBeChecked();
  });

  it("says the format belongs to this match only", () => {
    render(<MatchForm team={TEAM} />);

    expect(screen.getByText("Solo cambia este partido: el formato del equipo no se modifica.")).toBeInTheDocument();
  });
});
