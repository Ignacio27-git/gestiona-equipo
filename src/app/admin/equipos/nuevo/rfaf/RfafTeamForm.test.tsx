import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ previewRfafTeamAction: vi.fn(), createRfafTeamAction: vi.fn() }));
vi.mock("@/app/admin/equipos/nuevo/rfaf/actions", () => actions);

import { RfafTeamForm } from "@/app/admin/equipos/nuevo/rfaf/RfafTeamForm";

const OPTIONS = [
  { id: "F7", label: "Fútbol 7 · 2 × 30 min" },
  { id: "F8", label: "Fútbol 8 · 2 × 30 min" },
];
const CAL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?x=1";
const TEAM = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1";
const PREVIEW = {
  teamName: "Benjamín A",
  players: [{ name: "Ana Pérez" }, { name: "Luis Gómez" }],
  fixtures: [
    { round: 9, date: "2026-12-20", time: "11:30", opponent: "CD Rival", isHome: true },
    { round: null, date: null, time: null, opponent: "Otro FC", isHome: false },
  ],
};
const OK = { kind: "preview", seq: 1, urls: { calendarUrl: CAL, teamUrl: TEAM }, preview: PREVIEW };

function submitPreview() {
  fireEvent.change(screen.getByLabelText("Enlace del calendario"), { target: { value: CAL } });
  fireEvent.change(screen.getByLabelText("Enlace del equipo"), { target: { value: TEAM } });
  fireEvent.click(screen.getByRole("button", { name: "Ver vista previa" }));
}

describe("RfafTeamForm", () => {
  beforeEach(() => {
    actions.previewRfafTeamAction.mockReset();
    actions.createRfafTeamAction.mockReset();
  });

  it("starts with two url fields and no Confirm (S-RTO-10)", () => {
    render(<RfafTeamForm options={OPTIONS} />);

    expect(screen.getByLabelText("Enlace del calendario")).toHaveAttribute("type", "url");
    expect(screen.getByLabelText("Enlace del equipo")).toHaveAttribute("type", "url");
    expect(screen.getByRole("button", { name: "Ver vista previa" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Crear equipo" })).toBeNull();
  });

  it("shows the team name, every player and each fixture after a preview (S-RTO-6)", async () => {
    actions.previewRfafTeamAction.mockResolvedValue(OK);
    render(<RfafTeamForm options={OPTIONS} />);

    submitPreview();

    expect(await screen.findByRole("heading", { name: "Benjamín A" })).toBeInTheDocument();
    const players = within(screen.getByRole("list", { name: "Jugadores" })).getAllByRole("listitem");
    expect(players.map((p) => p.textContent)).toEqual(["Ana Pérez", "Luis Gómez"]);
    const fixtures = within(screen.getByRole("list", { name: "Partidos" })).getAllByRole("listitem");
    expect(fixtures).toHaveLength(2);
    expect(fixtures[0]).toHaveTextContent("CD Rival");
    expect(fixtures[0]).toHaveTextContent("Jornada 9");
    expect(fixtures[0]).toHaveTextContent("20 dic 2026");
    expect(fixtures[0]).toHaveTextContent("11:30");
    expect(fixtures[0]).toHaveTextContent("Local");
    expect(fixtures[1]).toHaveTextContent("Otro FC");
    expect(fixtures[1]).toHaveTextContent("Fecha por confirmar");
    expect(fixtures[1]).toHaveTextContent("Visitante");
    expect(screen.getByRole("button", { name: "Crear equipo" })).toBeInTheDocument();
  });

  it("shows «Consultando la RFAF…» and disables the submit while pending (S-RTO-8)", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.previewRfafTeamAction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<RfafTeamForm options={OPTIONS} />);

    submitPreview();

    expect(await screen.findByRole("status")).toHaveTextContent("Consultando la RFAF…");
    expect(screen.getByRole("button", { name: "Ver vista previa" })).toBeDisabled();
    finish(OK);
    await screen.findByRole("heading", { name: "Benjamín A" });
    expect(screen.queryByText("Consultando la RFAF…")).toBeNull();
  });

  it("keeps Confirm absent after a failed preview and offers the manual link (S-RTO-10, S-RTO-15)", async () => {
    actions.previewRfafTeamAction.mockResolvedValue({
      kind: "error",
      seq: 1,
      urls: { calendarUrl: CAL, teamUrl: TEAM },
      message: "RFAF no disponible en este momento. Inténtalo de nuevo más tarde.",
    });
    render(<RfafTeamForm options={OPTIONS} />);

    submitPreview();

    expect(await screen.findByRole("alert")).toHaveTextContent("RFAF no disponible en este momento.");
    expect(screen.queryByRole("button", { name: "Crear equipo" })).toBeNull();
    expect(screen.getByRole("link", { name: "Dar de alta a mano" })).toHaveAttribute("href", "/admin/equipos/nuevo");
    expect(screen.getByLabelText("Enlace del equipo")).toHaveValue(TEAM);
  });

  it("hides Confirm as soon as either link is edited (S-RTO-9)", async () => {
    actions.previewRfafTeamAction.mockResolvedValue(OK);
    render(<RfafTeamForm options={OPTIONS} />);
    submitPreview();
    await screen.findByRole("button", { name: "Crear equipo" });

    fireEvent.input(screen.getByLabelText("Enlace del equipo"), { target: { value: `${TEAM}9` } });

    expect(screen.queryByRole("button", { name: "Crear equipo" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Benjamín A" })).toBeNull();
  });

  it("shows Confirm again after a new successful preview", async () => {
    actions.previewRfafTeamAction.mockResolvedValue(OK);
    render(<RfafTeamForm options={OPTIONS} />);
    submitPreview();
    await screen.findByRole("button", { name: "Crear equipo" });
    fireEvent.input(screen.getByLabelText("Enlace del calendario"), { target: { value: `${CAL}2` } });
    expect(screen.queryByRole("button", { name: "Crear equipo" })).toBeNull();
    actions.previewRfafTeamAction.mockResolvedValue({ ...OK, seq: 2 });

    fireEvent.click(screen.getByRole("button", { name: "Ver vista previa" }));

    expect(await screen.findByRole("button", { name: "Crear equipo" })).toBeInTheDocument();
  });

  it("prefills an editable team name and sends only text fields: never player data (S-RTO-12, RTO-8)", async () => {
    actions.previewRfafTeamAction.mockResolvedValue(OK);
    actions.createRfafTeamAction.mockResolvedValue({ error: null });
    render(<RfafTeamForm options={OPTIONS} />);
    submitPreview();
    const name = await screen.findByLabelText("Nombre del equipo");
    expect(name).toHaveValue("Benjamín A");

    fireEvent.change(name, { target: { value: "Benjamín B" } });
    fireEvent.change(screen.getByLabelText("Nombre de la primera equipación"), { target: { value: "Local" } });
    fireEvent.click(screen.getByLabelText("Fútbol 8 · 2 × 30 min"));
    fireEvent.click(screen.getByRole("button", { name: "Crear equipo" }));

    await waitFor(() => expect(actions.createRfafTeamAction).toHaveBeenCalledTimes(1));
    const data = actions.createRfafTeamAction.mock.calls[0]![1] as FormData;
    expect([...data.keys()].sort()).toEqual(["calendarUrl", "kitName", "name", "preset", "teamUrl"]);
    expect(Object.fromEntries(data.entries())).toEqual({
      name: "Benjamín B",
      preset: "F8",
      kitName: "Local",
      calendarUrl: CAL,
      teamUrl: TEAM,
    });
    expect(document.querySelector("form:last-of-type")?.innerHTML).not.toContain("Ana Pérez");
  });

  it("shows a refusal of the confirm step and keeps what was typed", async () => {
    actions.previewRfafTeamAction.mockResolvedValue(OK);
    actions.createRfafTeamAction.mockResolvedValue({
      error: "Escribe el nombre de la primera equipación.",
      values: { name: "Benjamín A", preset: "F8", kitName: "" },
    });
    render(<RfafTeamForm options={OPTIONS} />);
    submitPreview();
    await screen.findByRole("button", { name: "Crear equipo" });

    fireEvent.change(screen.getByLabelText("Nombre de la primera equipación"), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Crear equipo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Escribe el nombre de la primera equipación.");
    await waitFor(() => expect(screen.getByLabelText("Fútbol 8 · 2 × 30 min")).toBeChecked());
  });
});
