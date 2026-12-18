import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ importRfafTeamAction: vi.fn() }));
vi.mock("@/app/admin/equipos/[teamId]/actions", () => actions);

import { RfafImportForm } from "@/app/admin/equipos/[teamId]/RfafImportForm";

const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const CAL = "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?x=1";
const TEAM = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1";
const SUMMARY = {
  playersAdded: 12,
  playersLinked: 5,
  playersSkipped: 1,
  matchesAdded: 9,
  matchesLinked: 4,
  matchesSkipped: 2,
  fixturesWithoutDate: 3,
  linksAlreadyRegistered: false,
};

describe("RfafImportForm for a team with stored links", () => {
  beforeEach(() => actions.importRfafTeamAction.mockReset());

  it("shows only the start button first: no confirmation, no link fields and no call (RI-2 S1, RI-13 S2)", () => {
    render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    expect(screen.getByRole("button", { name: "Importar desde la RFAF" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Confirmar importación" })).toBeNull();
    expect(screen.queryByLabelText("Enlace del calendario")).toBeNull();
    expect(actions.importRfafTeamAction).not.toHaveBeenCalled();
  });

  it("asks for confirmation before anything is fetched, and cancelling makes no call (RI-2 S1, S2)", () => {
    render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));

    expect(screen.getByText(/no se modifica ni se borra nada/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar importación" })).toHaveAttribute("type", "submit");
    expect(actions.importRfafTeamAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.queryByRole("button", { name: "Confirmar importación" })).toBeNull();
    expect(screen.getByRole("button", { name: "Importar desde la RFAF" })).toBeInTheDocument();
    expect(actions.importRfafTeamAction).not.toHaveBeenCalled();
  });

  it("tells the admin the links were already registered, and keeps the counts (RO-1 S3)", async () => {
    actions.importRfafTeamAction.mockResolvedValue({ kind: "done", summary: { ...SUMMARY, linksAlreadyRegistered: true } });
    render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));

    const summary = await screen.findByRole("region", { name: "Resultado de la importación" });
    expect(within(summary).getByText(/los enlaces ya estaban registrados/i)).toBeInTheDocument();
    expect(within(summary).getByText("Jugadores añadidos").nextSibling).toHaveTextContent("12");
  });

  it("shows no already-registered notice on a normal import", async () => {
    actions.importRfafTeamAction.mockResolvedValue({ kind: "done", summary: SUMMARY });
    render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));

    await screen.findByRole("region", { name: "Resultado de la importación" });
    expect(screen.queryByText(/ya estaban registrados/i)).toBeNull();
  });

  it("posts only the team id on confirm, then shows the seven counts, linked ones included (RI-2 S3, P7)", async () => {
    actions.importRfafTeamAction.mockResolvedValue({ kind: "done", summary: SUMMARY });
    const { container } = render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));

    const summary = await screen.findByRole("region", { name: "Resultado de la importación" });
    expect(within(summary).getByText("Jugadores añadidos").nextSibling).toHaveTextContent("12");
    expect(within(summary).getByText("Jugadores omitidos (ya existían)").nextSibling).toHaveTextContent("1");
    expect(within(summary).getByText("Partidos añadidos").nextSibling).toHaveTextContent("9");
    expect(within(summary).getByText("Partidos omitidos (ya existían)").nextSibling).toHaveTextContent("2");
    expect(within(summary).getByText("Partidos omitidos (sin fecha)").nextSibling).toHaveTextContent("3");
    expect(within(summary).getByText("Jugadores vinculados").nextSibling).toHaveTextContent("5");
    expect(within(summary).getByText("Partidos vinculados").nextSibling).toHaveTextContent("4");
    expect(within(summary).getAllByRole("term")).toHaveLength(7);
    const posted = actions.importRfafTeamAction.mock.calls[0]?.[1] as FormData;
    expect([...posted.keys()]).toEqual(["teamId"]);
    expect(posted.get("teamId")).toBe(TEAM_ID);
    expect(container.querySelector('input[name="calendarUrl"]')).toBeNull();
    expect(screen.queryByRole("button", { name: "Confirmar importación" })).toBeNull();
  });

  it("shows «Importando…» and disables the confirm button while the import runs", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.importRfafTeamAction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));

    expect(await screen.findByText("Importando desde la RFAF…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar importación" })).toBeDisabled();

    finish({ kind: "done", summary: SUMMARY });
    expect(await screen.findByRole("region", { name: "Resultado de la importación" })).toBeInTheDocument();
  });

  it("shows the Spanish error and no counts when the import failed, and lets the admin retry (RI-6 S2, RI-11)", async () => {
    actions.importRfafTeamAction.mockResolvedValue({
      kind: "error",
      message: "RFAF no disponible en este momento. Inténtalo de nuevo más tarde.",
      urls: { calendarUrl: "", teamUrl: "" },
    });
    render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("RFAF no disponible en este momento. Inténtalo de nuevo más tarde.");
    expect(screen.queryByRole("region", { name: "Resultado de la importación" })).toBeNull();
    expect(screen.getByRole("button", { name: "Confirmar importación" })).toBeEnabled();
  });

  it("clears the previous error when the admin cancels, and shows the next failure again", async () => {
    const failure = { kind: "error", message: "RFAF no disponible en este momento. Inténtalo de nuevo más tarde.", urls: { calendarUrl: "", teamUrl: "" } };
    actions.importRfafTeamAction.mockResolvedValueOnce(failure).mockResolvedValueOnce({ ...failure });
    render(<RfafImportForm teamId={TEAM_ID} hasSource />);

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("RFAF no disponible en este momento.");
  });
});

describe("RfafImportForm for a legacy team without links (RO-1)", () => {
  beforeEach(() => actions.importRfafTeamAction.mockReset());

  it("shows the two link fields next to the start button and posts them with the team id", async () => {
    actions.importRfafTeamAction.mockResolvedValue({ kind: "done", summary: SUMMARY });
    render(<RfafImportForm teamId={TEAM_ID} hasSource={false} />);

    expect(screen.getByLabelText("Enlace del calendario")).toHaveAttribute("type", "url");
    expect(screen.getByLabelText("Enlace del equipo")).toHaveAttribute("type", "url");
    fireEvent.change(screen.getByLabelText("Enlace del calendario"), { target: { value: CAL } });
    fireEvent.change(screen.getByLabelText("Enlace del equipo"), { target: { value: TEAM } });
    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));

    await waitFor(() => expect(actions.importRfafTeamAction).toHaveBeenCalledTimes(1));
    const posted = actions.importRfafTeamAction.mock.calls[0]?.[1] as FormData;
    expect(Object.fromEntries(posted.entries())).toEqual({ teamId: TEAM_ID, calendarUrl: CAL, teamUrl: TEAM });
  });

  it("keeps the typed links when the validator rejects them and shows the 3.1 message", async () => {
    actions.importRfafTeamAction.mockResolvedValue({
      kind: "error",
      message: "El enlace del equipo no es válido. Pega la dirección de la página del equipo en rfaf.es.",
      urls: { calendarUrl: CAL, teamUrl: "https://evil.example/t" },
    });
    render(<RfafImportForm teamId={TEAM_ID} hasSource={false} />);

    fireEvent.change(screen.getByLabelText("Enlace del calendario"), { target: { value: CAL } });
    fireEvent.change(screen.getByLabelText("Enlace del equipo"), { target: { value: "https://evil.example/t" } });
    fireEvent.click(screen.getByRole("button", { name: "Importar desde la RFAF" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar importación" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("El enlace del equipo no es válido.");
    expect(screen.getByLabelText("Enlace del calendario")).toHaveValue(CAL);
    expect(screen.getByLabelText("Enlace del equipo")).toHaveValue("https://evil.example/t");
  });
});
