import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { recordLiveEventAction, push } = vi.hoisted(() => ({ recordLiveEventAction: vi.fn(), push: vi.fn() }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => ({ recordLiveEventAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { LineupEditor } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/LineupEditor";

const CANDIDATES = [
  { id: "a", name: "Marta", number: 7, guest: false },
  { id: "b", name: "Nora", number: null, guest: false },
  { id: "c", name: "Lola", number: 9, guest: false },
  { id: "g", name: "Pablo", number: 12, guest: true },
];
const FORMAT = { playersOnField: 2, periods: 2, periodMinutes: 25, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };

const renderEditor = (props: Partial<React.ComponentProps<typeof LineupEditor>> = {}) =>
  render(<LineupEditor teamId="t1" matchId="m1" format={FORMAT} candidates={CANDIDATES} initial={null} {...props} />);

const choose = (player: string, option: "Titular" | "Banquillo" | "No viene") =>
  fireEvent.click(within(screen.getByRole("group", { name: new RegExp(`^${player}`) })).getByRole("radio", { name: option }));

describe("LineupEditor", () => {
  beforeEach(() => {
    recordLiveEventAction.mockReset();
    push.mockReset();
  });

  test("lists the squad and the guests, everybody starting as «No viene»", () => {
    renderEditor();
    expect(screen.getAllByRole("group", { name: /^(Marta|Nora|Lola|Pablo)/ })).toHaveLength(4);
    for (const radio of screen.getAllByRole("radio", { name: "No viene" })) expect(radio).toBeChecked();
    expect(screen.getByRole("group", { name: /^Pablo.*invitado/ })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /^Nora.*sin dorsal/ })).toBeInTheDocument();
  });

  test("counts starters against the format and the called-up players", () => {
    renderEditor();
    choose("Marta", "Titular");
    choose("Nora", "Banquillo");
    expect(screen.getByText("Titulares: 1 de 2 · Convocados: 2")).toBeInTheDocument();
  });

  test("a different number of starters is only a notice: it never blocks saving (D-10)", () => {
    renderEditor();
    choose("Marta", "Titular");
    expect(screen.getByRole("status")).toHaveTextContent("El formato pide 2 titulares");
    expect(screen.getByRole("button", { name: "Guardar alineación" })).toBeEnabled();
    choose("Nora", "Titular");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("saving is not possible without any starter", () => {
    renderEditor();
    choose("Nora", "Banquillo");
    expect(screen.getByRole("button", { name: "Guardar alineación" })).toBeDisabled();
    expect(screen.getByText("Elige al menos un titular.")).toBeInTheDocument();
  });

  test("saving records one lineup-set event in squad order and opens the live console (R4.4)", async () => {
    recordLiveEventAction.mockResolvedValue({ ok: true, log: [] });
    renderEditor();
    choose("Pablo", "Titular");
    choose("Lola", "Banquillo");
    choose("Marta", "Titular");
    fireEvent.click(screen.getByRole("button", { name: "Guardar alineación" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/equipos/t1/partidos/m1/directo"));
    expect(recordLiveEventAction).toHaveBeenCalledTimes(1);
    const sent = recordLiveEventAction.mock.calls[0]![0];
    expect(sent).toMatchObject({ teamId: "t1", matchId: "m1", event: { type: "lineup-set", starters: ["a", "g"], bench: ["c"] } });
    expect(sent.event.id).toEqual(expect.any(String));
    expect(sent.event.at).toEqual(expect.any(Number));
  });

  test("a failed save shows the message and the retry resends the very same event (R4.17)", async () => {
    recordLiveEventAction
      .mockResolvedValueOnce({ ok: false, code: "no-disponible", message: "No se ha podido completar la operación.", retryable: true })
      .mockResolvedValueOnce({ ok: true, log: [] });
    renderEditor();
    choose("Marta", "Titular");
    fireEvent.click(screen.getByRole("button", { name: "Guardar alineación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha podido completar la operación.");
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Guardar alineación" }));
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(recordLiveEventAction.mock.calls[1]![0].event).toEqual(recordLiveEventAction.mock.calls[0]![0].event);
  });

  test("changing the choice after a failure makes a new event", async () => {
    recordLiveEventAction.mockResolvedValue({ ok: false, code: "no-disponible", message: "x", retryable: true });
    renderEditor();
    choose("Marta", "Titular");
    fireEvent.click(screen.getByRole("button", { name: "Guardar alineación" }));
    await screen.findByRole("alert");
    choose("Nora", "Titular");
    fireEvent.click(screen.getByRole("button", { name: "Guardar alineación" }));
    await waitFor(() => expect(recordLiveEventAction).toHaveBeenCalledTimes(2));
    expect(recordLiveEventAction.mock.calls[1]![0].event.id).not.toBe(recordLiveEventAction.mock.calls[0]![0].event.id);
  });

  test("starts from the lineup already stored, ignoring people no longer offered", () => {
    renderEditor({ initial: { starters: ["a", "gone"], bench: ["c"] } });
    expect(within(screen.getByRole("group", { name: /^Marta/ })).getByRole("radio", { name: "Titular" })).toBeChecked();
    expect(within(screen.getByRole("group", { name: /^Lola/ })).getByRole("radio", { name: "Banquillo" })).toBeChecked();
    expect(within(screen.getByRole("group", { name: /^Nora/ })).getByRole("radio", { name: "No viene" })).toBeChecked();
    expect(screen.getByText("Titulares: 1 de 2 · Convocados: 2")).toBeInTheDocument();
  });

  test("a guest added later shows up unselected without losing the choices made", () => {
    const { rerender } = renderEditor();
    choose("Marta", "Titular");
    rerender(
      <LineupEditor
        teamId="t1"
        matchId="m1"
        format={FORMAT}
        candidates={[...CANDIDATES, { id: "n", name: "Nuevo", number: null, guest: true }]}
        initial={null}
      />,
    );
    expect(within(screen.getByRole("group", { name: /^Marta/ })).getByRole("radio", { name: "Titular" })).toBeChecked();
    expect(within(screen.getByRole("group", { name: /^Nuevo/ })).getByRole("radio", { name: "No viene" })).toBeChecked();
  });
});
