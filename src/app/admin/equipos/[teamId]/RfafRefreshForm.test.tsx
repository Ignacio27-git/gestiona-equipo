import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ refreshRfafTeamAction: vi.fn() }));
vi.mock("@/app/admin/equipos/[teamId]/actions", () => actions);

import { RfafRefreshForm } from "@/app/admin/equipos/[teamId]/RfafRefreshForm";
import type { RefreshPlan } from "@/application/importer/refresh-plan";

const TEAM_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const FINGERPRINT = "f".repeat(64);
const SUMMARY = {
  playersAdded: 2,
  playersLinked: 3,
  playersSkipped: 4,
  matchesAdded: 5,
  matchesLinked: 6,
  matchesSkipped: 7,
  fixturesWithoutDate: 8,
  linksAlreadyRegistered: false,
};

const PLAN: RefreshPlan = {
  additions: {
    players: [{ name: "Lucía Nueva", sourceRef: "p:lucia nueva" }],
    matches: [{ opponent: "Rival Nuevo CF", isHome: true, date: "2027-01-10", round: 4, sourceRef: "m:4:h:rival nuevo cf" }],
  },
  links: {
    players: [{ id: "p-secret-id", name: "Marta Vinculada", sourceRef: "p:marta vinculada" }],
    matches: [
      { id: "m-secret-id", opponent: "Otro Club CD", isHome: false, date: "2027-02-14", round: 5, sourceRef: "m:5:a:otro club cd", hasEvents: true },
    ],
  },
  warnings: [
    { kind: "player-missing", player: { name: "Zoe Desaparecida" } },
    { kind: "match-date-changed", match: { opponent: "Fecha CF", isHome: true, date: "2027-03-01", round: 6 }, upstreamDate: "2027-03-08", hasEvents: true },
    { kind: "ambiguous", item: { entity: "player", name: "Ana Doble" } },
  ],
  fixturesWithoutDate: 1,
};

const preview = (overrides: Partial<{ plan: RefreshPlan; fingerprint: string; stale: boolean }> = {}) => ({
  kind: "preview" as const,
  plan: PLAN,
  fingerprint: FINGERPRINT,
  stale: false,
  ...overrides,
});

async function openPreview() {
  actions.refreshRfafTeamAction.mockResolvedValueOnce(preview());
  const view = render(<RfafRefreshForm teamId={TEAM_ID} />);
  fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));
  await screen.findByRole("region", { name: "Cambios propuestos" });
  return view;
}

describe("RfafRefreshForm", () => {
  beforeEach(() => actions.refreshRfafTeamAction.mockReset());

  it("starts idle with only the update button, calling nothing", () => {
    render(<RfafRefreshForm teamId={TEAM_ID} />);

    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Confirmar actualización" })).toBeNull();
    expect(actions.refreshRfafTeamAction).not.toHaveBeenCalled();
  });

  it("previews by posting only the team id and the preview step (RR-2)", async () => {
    await openPreview();

    const posted = actions.refreshRfafTeamAction.mock.calls[0]?.[1] as FormData;
    expect(Object.fromEntries(posted.entries())).toEqual({ teamId: TEAM_ID, step: "preview" });
  });

  it("shows additions, links and warnings in separate groups, with names (RR-2 S4, RR-17 S1)", async () => {
    await openPreview();

    const additions = screen.getByRole("group", { name: "Se añadirán: 1 jugador, 1 partido" });
    expect(within(within(additions).getByRole("group", { name: "Jugadores" })).getByText("Lucía Nueva")).toBeInTheDocument();
    expect(within(within(additions).getByRole("group", { name: "Partidos" })).getByText("Jornada 4 · 10/01/2027 · Rival Nuevo CF (local)")).toBeInTheDocument();

    const links = screen.getByRole("group", { name: "Se vincularán: 1 jugador, 1 partido" });
    expect(within(within(links).getByRole("group", { name: "Jugadores" })).getByText("Marta Vinculada")).toBeInTheDocument();
    expect(within(within(links).getByRole("group", { name: "Partidos" })).getByText("Jornada 5 · 14/02/2027 · Otro Club CD (visitante)")).toBeInTheDocument();
    expect(within(links).getByText(/con eventos registrados/i)).toBeInTheDocument();

    const warnings = screen.getByRole("group", { name: "Avisos: 3" });
    expect(within(warnings).getByText("Zoe Desaparecida")).toBeInTheDocument();
    expect(within(warnings).getByText("Ya no aparece en la RFAF. Se conserva en tu plantilla.")).toBeInTheDocument();
    expect(within(warnings).getByText("Jornada 6 · 01/03/2027 · Fecha CF (local)")).toBeInTheDocument();
    expect(within(warnings).getByText(/La RFAF indica otra fecha/)).toBeInTheDocument();
    expect(within(warnings).getByText("Ana Doble")).toBeInTheDocument();
    expect(within(warnings).getByText("Hay varias coincidencias sin vincular. No se vincula ninguna.")).toBeInTheDocument();
    expect(additions).not.toContainElement(within(warnings).getByText("Zoe Desaparecida"));
  });

  it("offers the confirm control only when there is something to apply (RR-2 S4)", async () => {
    await openPreview();
    expect(screen.getByRole("button", { name: "Confirmar actualización" })).toHaveAttribute("type", "submit");

    actions.refreshRfafTeamAction.mockResolvedValueOnce(
      preview({ plan: { ...PLAN, additions: { players: [], matches: [] }, links: { players: [], matches: [] } } }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirmar actualización" }));

    expect(await screen.findByText("No hay cambios que aplicar.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar actualización" })).toBeNull();
    expect(screen.getByRole("group", { name: "Avisos: 3" })).toBeInTheDocument();
  });

  it("counts large additions per kind, omits an empty sub-group and keeps match rows out of the uppercase name style", async () => {
    const players = Array.from({ length: 11 }, (_, i) => ({ name: `Jugador ${i}`, sourceRef: `p:${i}` }));
    const matches = Array.from({ length: 24 }, (_, i) => ({ opponent: `Rival ${i}`, isHome: i % 2 === 0, date: "2027-01-10", round: i + 1, sourceRef: `m:${i}` }));
    actions.refreshRfafTeamAction.mockResolvedValueOnce(
      preview({ plan: { ...PLAN, additions: { players, matches }, links: { players: [], matches: [] }, warnings: [] } }),
    );
    render(<RfafRefreshForm teamId={TEAM_ID} />);
    fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));

    const additions = await screen.findByRole("group", { name: "Se añadirán: 11 jugadores, 24 partidos" });
    expect(within(within(additions).getByRole("group", { name: "Jugadores" })).getAllByRole("listitem")).toHaveLength(11);
    expect(within(within(additions).getByRole("group", { name: "Partidos" })).getAllByRole("listitem")).toHaveLength(24);
    expect(screen.getByText("Jornada 1 · 10/01/2027 · Rival 0 (local)")).not.toHaveClass("type-team");
    expect(screen.getByText("Jugador 0")).toHaveClass("type-team");
    expect(screen.queryByRole("group", { name: /^Se vincularán/ })).toBeNull();
    expect(screen.queryByRole("group", { name: /^Avisos/ })).toBeNull();

    actions.refreshRfafTeamAction.mockResolvedValueOnce(
      preview({ plan: { ...PLAN, additions: { players: [], matches: matches.slice(0, 2) } } }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirmar actualización" }));
    const matchesOnly = await screen.findByRole("group", { name: "Se añadirán: 2 partidos" });
    expect(within(matchesOnly).queryByRole("group", { name: "Jugadores" })).toBeNull();
  });

  it("names the only action «Volver» when there is nothing to apply, and it returns to idle without a call", async () => {
    actions.refreshRfafTeamAction.mockResolvedValueOnce(
      preview({ plan: { ...PLAN, additions: { players: [], matches: [] }, links: { players: [], matches: [] } } }),
    );
    render(<RfafRefreshForm teamId={TEAM_ID} />);
    fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));
    await screen.findByText("No hay cambios que aplicar.");

    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Volver" }));

    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toHaveFocus();
    expect(actions.refreshRfafTeamAction).toHaveBeenCalledTimes(1);
  });

  it("moves focus to the proposed changes after the preview, so keyboard users keep their place", async () => {
    await openPreview();

    await waitFor(() => expect(screen.getByRole("region", { name: "Cambios propuestos" })).toHaveFocus());
  });

  it("moves focus to the result after confirming, and «Volver a actualizar» returns to idle without a call", async () => {
    await openPreview();
    actions.refreshRfafTeamAction.mockResolvedValueOnce({ kind: "done", summary: SUMMARY });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar actualización" }));

    const summary = await screen.findByRole("region", { name: "Resultado de la actualización" });
    await waitFor(() => expect(summary).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Volver a actualizar" }));

    expect(screen.queryByRole("region", { name: "Resultado de la actualización" })).toBeNull();
    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toHaveFocus();
    expect(actions.refreshRfafTeamAction).toHaveBeenCalledTimes(2);

    actions.refreshRfafTeamAction.mockResolvedValueOnce(preview());
    fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));
    const proposed = await screen.findByRole("region", { name: "Cambios propuestos" });
    await waitFor(() => expect(proposed).toHaveFocus());
  });

  it("moves focus to the error after a failed request", async () => {
    actions.refreshRfafTeamAction.mockResolvedValueOnce({ kind: "error", message: "RFAF no disponible: la conexión con la RFAF no está configurada." });
    render(<RfafRefreshForm teamId={TEAM_ID} />);
    fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));

    const alert = await screen.findByRole("alert");
    await waitFor(() => expect(document.activeElement).toContainElement(alert));
    expect(document.activeElement).not.toBe(document.body);
  });

  it("does not steal focus on the first render", () => {
    render(<RfafRefreshForm teamId={TEAM_ID} />);

    expect(document.body).toHaveFocus();
  });

  it("confirms with only the team id, the step and the opaque fingerprint: no names, plan or links in hidden fields (RR-3 S2)", async () => {
    const { container } = await openPreview();

    const hidden = [...container.querySelectorAll('input[type="hidden"]')].map((input) => [(input as HTMLInputElement).name, (input as HTMLInputElement).value]);
    expect(Object.fromEntries(hidden)).toEqual({ teamId: TEAM_ID, step: "confirm", fingerprint: FINGERPRINT });
    expect(container.innerHTML).not.toMatch(/p-secret-id|m-secret-id|p:lucia nueva|rfaf\.es/);

    actions.refreshRfafTeamAction.mockResolvedValueOnce({ kind: "done", summary: SUMMARY });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar actualización" }));

    await screen.findByRole("region", { name: "Resultado de la actualización" });
    const posted = actions.refreshRfafTeamAction.mock.calls[1]?.[1] as FormData;
    expect(Object.fromEntries(posted.entries())).toEqual({ teamId: TEAM_ID, step: "confirm", fingerprint: FINGERPRINT });
  });

  it("shows seven summary rows, linked counts included, taken from the result (RR-15 S1, P7)", async () => {
    await openPreview();
    actions.refreshRfafTeamAction.mockResolvedValueOnce({ kind: "done", summary: SUMMARY });

    fireEvent.click(screen.getByRole("button", { name: "Confirmar actualización" }));

    const summary = await screen.findByRole("region", { name: "Resultado de la actualización" });
    const expected: [string, string][] = [
      ["Jugadores añadidos", "2"],
      ["Jugadores vinculados", "3"],
      ["Jugadores omitidos (ya existían)", "4"],
      ["Partidos añadidos", "5"],
      ["Partidos vinculados", "6"],
      ["Partidos omitidos (ya existían)", "7"],
      ["Partidos omitidos (sin fecha)", "8"],
    ];
    expect(within(summary).getAllByRole("term")).toHaveLength(7);
    for (const [label, value] of expected) {
      expect(within(summary).getByText(label).nextSibling).toHaveTextContent(value);
    }
    expect(screen.queryByRole("button", { name: "Confirmar actualización" })).toBeNull();
  });

  it("shows the pending state and disables the submit while a request runs", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.refreshRfafTeamAction.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    render(<RfafRefreshForm teamId={TEAM_ID} />);

    fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));

    expect(await screen.findByText("Consultando la RFAF…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toBeDisabled();

    finish(preview());
    expect(await screen.findByRole("region", { name: "Cambios propuestos" })).toBeInTheDocument();
  });

  it("cancelling after the preview returns to idle and makes no further call (RR-15 S2)", async () => {
    await openPreview();
    expect(actions.refreshRfafTeamAction).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toHaveFocus();
    expect(screen.queryByRole("region", { name: "Cambios propuestos" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Confirmar actualización" })).toBeNull();
    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toBeEnabled();
    expect(actions.refreshRfafTeamAction).toHaveBeenCalledTimes(1);
  });

  it("shows the fresh preview with a notice when the data changed since the preview (RR-8 S2)", async () => {
    await openPreview();
    actions.refreshRfafTeamAction.mockResolvedValueOnce(
      preview({
        stale: true,
        fingerprint: "e".repeat(64),
        plan: { ...PLAN, additions: { players: [{ name: "Berta Recién Llegada", sourceRef: "p:berta" }], matches: [] } },
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Confirmar actualización" }));

    expect(await screen.findByText("Berta Recién Llegada")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Los datos han cambiado desde la vista previa. Revisa los cambios actualizados antes de confirmar.",
    );
    expect(screen.queryByText("Lucía Nueva")).toBeNull();
  });

  it("shows the Spanish error and no plan when the RFAF is not available (RR-9 S1)", async () => {
    actions.refreshRfafTeamAction.mockResolvedValueOnce({ kind: "error", message: "RFAF no disponible: la conexión con la RFAF no está configurada." });
    render(<RfafRefreshForm teamId={TEAM_ID} />);

    fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("RFAF no disponible");
    expect(screen.queryByRole("region", { name: "Cambios propuestos" })).toBeNull();
    expect(screen.getByRole("button", { name: "Actualizar desde la RFAF" })).toBeEnabled();
  });

  it("a stale preview still allows cancelling without a call", async () => {
    actions.refreshRfafTeamAction.mockResolvedValueOnce(preview({ stale: true }));
    render(<RfafRefreshForm teamId={TEAM_ID} />);
    fireEvent.click(screen.getByRole("button", { name: "Actualizar desde la RFAF" }));
    await screen.findByRole("region", { name: "Cambios propuestos" });

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.queryByRole("status")).toBeNull();
    expect(actions.refreshRfafTeamAction).toHaveBeenCalledTimes(1);
  });
});
