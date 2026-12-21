import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { recordLiveEventAction, push, readRecordingFence } = vi.hoisted(() => ({
  recordLiveEventAction: vi.fn(),
  push: vi.fn(),
  readRecordingFence: vi.fn(async (): Promise<{ deviceId: string; epoch: number } | null> => null),
}));
vi.mock("@/app/_local-store/recording-fence", () => ({ readRecordingFence }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => ({ recordLiveEventAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { LineupEditor } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/LineupEditor";

const CANDIDATES = [
  { id: "a", name: "Marta", number: 7, guest: false, position: "GK" as const },
  { id: "b", name: "Nora", number: null, guest: false, position: "DEF" as const },
  { id: "c", name: "Lola", number: 9, guest: false },
  { id: "g", name: "Pablo", number: 12, guest: true },
];
const FORMAT = { playersOnField: 7, periods: 2, periodMinutes: 25, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };

const renderEditor = (props: Partial<React.ComponentProps<typeof LineupEditor>> = {}) =>
  render(<LineupEditor teamId="t1" matchId="m1" format={FORMAT} candidates={CANDIDATES} initial={null} {...props} />);

const magnet = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name},`) });
const placeOf = (name: string) => magnet(name).getAttribute("data-place");
const slotOf = (name: string) => magnet(name).closest("li")?.getAttribute("data-slot");
const press = (name: string) => fireEvent.click(magnet(name));
const callUp = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Convocar a ${name}`) }));
const freeSlot = (role: string) => screen.getByRole("button", { name: `Puesto libre: ${role}` });
const zone = (name: "Banquillo" | "No viene") => screen.getByRole("region", { name });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Guardar alineación" }));
const swapBar = () => screen.queryByRole("group", { name: "Confirmar el intercambio" });
const substitutionBar = () => screen.queryByRole("group", { name: "Confirmar el cambio" });

/** Convoke a player and put them on the pitch by taps: «Convocar», the bench magnet, then the free slot. */
const place = (name: string, role: string) => {
  callUp(name);
  press(name);
  fireEvent.click(freeSlot(role));
};

const originalElementAt = document.elementFromPoint;
const drag = (source: HTMLElement, over: Element) => {
  document.elementFromPoint = () => over;
  fireEvent.pointerDown(source, { pointerId: 1, clientX: 0, clientY: 0, button: 0, isPrimary: true });
  fireEvent.pointerMove(source, { pointerId: 1, clientX: 30, clientY: 30 });
  fireEvent.pointerUp(source, { pointerId: 1, clientX: 40, clientY: 40 });
};

describe("LineupEditor layout and a new lineup (S26, S28)", () => {
  beforeEach(() => {
    recordLiveEventAction.mockReset();
    push.mockReset();
  });
  afterEach(() => {
    document.elementFromPoint = originalElementAt;
  });

  test("replaces the radios with the formation select, the pitch, the bench and «No viene» (S26)", () => {
    renderEditor();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByLabelText("Formación")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Jugadores en el campo" })).toBeInTheDocument();
    expect(zone("Banquillo")).toBeInTheDocument();
    expect(zone("No viene")).toBeInTheDocument();
  });

  test("a new lineup: default formation, seven free slots, empty bench, everybody in «No viene», cannot be saved (S28)", () => {
    renderEditor();
    expect(screen.getByLabelText("Formación")).toHaveValue("f7-3-2-1");
    expect(document.querySelectorAll("[data-free-slot]")).toHaveLength(7);
    expect(within(zone("Banquillo")).queryAllByRole("button")).toHaveLength(0);
    for (const candidate of CANDIDATES) expect(placeOf(candidate.name)).toBe("out");
    expect(within(zone("No viene")).getAllByRole("button", { name: /^Convocar a / })).toHaveLength(4);
    expect(screen.getByText("Elige al menos un titular.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar alineación" })).toBeDisabled();
    expect(screen.getByText("Titulares: 0 de 7 · Convocados: 0")).toBeInTheDocument();
  });

  test("magnets carry no minutes or delta before kickoff, on the pitch, the bench or «No viene»", () => {
    renderEditor();
    place("Marta", "portero");
    callUp("Nora");
    expect(document.querySelectorAll(".magnet-minutes, .magnet-delta")).toHaveLength(0);
    expect(magnet("Marta")).toHaveAccessibleName("Marta, dorsal 7, portero, en el campo");
    expect(magnet("Lola")).toHaveAccessibleName("Lola, dorsal 9, no viene");
  });

  test("tells a guest apart in the spoken label of its magnet", () => {
    renderEditor();
    expect(screen.getByRole("button", { name: /^Pablo, dorsal 12.*invitado/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Nora, sin dorsal/ })).toBeInTheDocument();
  });
});

describe("LineupEditor moves by tap (S27, S43, S44, S45)", () => {
  beforeEach(() => {
    recordLiveEventAction.mockReset();
    push.mockReset();
  });

  test("«Convocar» moves a «No viene» player to the bench, nothing is recorded (S41, S44, S45)", () => {
    renderEditor();
    callUp("Marta");
    expect(placeOf("Marta")).toBe("bench");
    expect(within(zone("Banquillo")).getByRole("button", { name: /^Marta,/ })).toBeInTheDocument();
    expect(screen.getByText("Titulares: 0 de 7 · Convocados: 1")).toBeInTheDocument();
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });

  test("a bench player and a free slot: the player is placed at once, with no confirm bar (S22, S42)", () => {
    renderEditor();
    callUp("Marta");
    press("Marta");
    expect(screen.getByRole("group", { name: "Colocar a Marta" })).toBeInTheDocument();
    fireEvent.click(freeSlot("portero"));
    expect(placeOf("Marta")).toBe("pitch");
    expect(slotOf("Marta")).toBe("gk");
    expect(screen.queryByRole("group", { name: "Colocar a Marta" })).not.toBeInTheDocument();
    expect(swapBar()).not.toBeInTheDocument();
    expect(substitutionBar()).not.toBeInTheDocument();
    expect(screen.getByText("Titulares: 1 de 7 · Convocados: 1")).toBeInTheDocument();
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });

  test("a pitch player and a free slot vacates the origin slot (S21)", () => {
    renderEditor();
    place("Marta", "portero");
    press("Marta");
    fireEvent.click(freeSlot("delantero"));
    expect(slotOf("Marta")).toBe("fwd-1");
    expect(screen.getByRole("button", { name: "Puesto libre: portero" })).toBeInTheDocument();
  });

  test("two pitch players swap at once, with no bar (S43)", () => {
    renderEditor();
    place("Marta", "portero");
    place("Nora", "delantero");
    press("Marta");
    press("Nora");
    expect(slotOf("Marta")).toBe("fwd-1");
    expect(slotOf("Nora")).toBe("gk");
    expect(swapBar()).not.toBeInTheDocument();
    expect(substitutionBar()).not.toBeInTheDocument();
  });

  test("a pitch player and a bench player exchange at once, with no bar", () => {
    renderEditor();
    place("Marta", "portero");
    callUp("Lola");
    press("Marta");
    press("Lola");
    expect(slotOf("Lola")).toBe("gk");
    expect(placeOf("Marta")).toBe("bench");
    expect(substitutionBar()).not.toBeInTheDocument();
  });

  test("«Al banquillo» is offered for a pitch player only and frees the slot (S39, S44)", () => {
    renderEditor();
    place("Marta", "portero");
    callUp("Nora");
    press("Nora");
    expect(screen.queryByRole("button", { name: "Al banquillo" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    press("Marta");
    expect(screen.getByRole("group", { name: "Colocar a Marta" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Al banquillo" }));
    expect(placeOf("Marta")).toBe("bench");
    expect(screen.getByRole("button", { name: "Puesto libre: portero" })).toBeInTheDocument();
  });

  test("«No viene» from the pitch and from the bench takes the player out of the lineup (S27, S40, S44)", () => {
    renderEditor();
    place("Marta", "portero");
    callUp("Nora");
    press("Marta");
    fireEvent.click(within(screen.getByRole("group", { name: "Colocar a Marta" })).getByRole("button", { name: "No viene" }));
    expect(placeOf("Marta")).toBe("out");
    press("Nora");
    fireEvent.click(within(screen.getByRole("group", { name: "Colocar a Nora" })).getByRole("button", { name: "No viene" }));
    expect(placeOf("Nora")).toBe("out");
    expect(screen.getByText("Titulares: 0 de 7 · Convocados: 0")).toBeInTheDocument();
  });

  test("a «No viene» magnet tapped, then an occupied slot: the player takes it and the occupant goes to the bench (R-C1b, S44)", () => {
    renderEditor();
    place("Marta", "portero");
    press("Lola");
    expect(placeOf("Lola")).toBe("out");
    expect(magnet("Lola")).toHaveAttribute("aria-pressed", "true");
    press("Marta");
    expect(slotOf("Lola")).toBe("gk");
    expect(placeOf("Marta")).toBe("bench");
    expect(substitutionBar()).not.toBeInTheDocument();
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });

  test("a «No viene» magnet tapped, then a free slot: the player is placed; tapping it twice lifts nothing", () => {
    renderEditor();
    press("Lola");
    fireEvent.click(freeSlot("delantero"));
    expect(slotOf("Lola")).toBe("fwd-1");
    press("Nora");
    press("Nora");
    expect(magnet("Nora")).toHaveAttribute("aria-pressed", "false");
    expect(placeOf("Nora")).toBe("out");
  });

  test("«Cancelar» and Escape drop the selection", () => {
    renderEditor();
    callUp("Marta");
    press("Marta");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("group", { name: "Colocar a Marta" })).not.toBeInTheDocument();
    press("Marta");
    fireEvent.keyDown(magnet("Marta"), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Colocar a Marta" })).not.toBeInTheDocument();
    expect(magnet("Marta")).toHaveFocus();
  });
});

describe("LineupEditor moves by drag (S39-S42)", () => {
  beforeEach(() => {
    recordLiveEventAction.mockReset();
    push.mockReset();
  });
  afterEach(() => {
    document.elementFromPoint = originalElementAt;
  });

  test("a «No viene» magnet dragged onto the bench list is called up (S41)", () => {
    renderEditor();
    drag(magnet("Marta"), zone("Banquillo"));
    expect(placeOf("Marta")).toBe("bench");
  });

  test("a «No viene» magnet dragged onto a free slot becomes a starter (S42)", () => {
    renderEditor();
    drag(magnet("Marta"), freeSlot("portero"));
    expect(placeOf("Marta")).toBe("pitch");
    expect(slotOf("Marta")).toBe("gk");
  });

  test("a pitch magnet dragged onto the bench list vacates its slot, with no bar (S39)", () => {
    renderEditor();
    place("Marta", "portero");
    drag(magnet("Marta"), zone("Banquillo"));
    expect(placeOf("Marta")).toBe("bench");
    expect(screen.getByRole("button", { name: "Puesto libre: portero" })).toBeInTheDocument();
    expect(swapBar()).not.toBeInTheDocument();
    expect(substitutionBar()).not.toBeInTheDocument();
  });

  test("a pitch or bench magnet dragged onto «No viene» leaves the lineup at once (S40)", () => {
    renderEditor();
    place("Marta", "portero");
    callUp("Nora");
    drag(magnet("Marta"), zone("No viene"));
    expect(placeOf("Marta")).toBe("out");
    drag(magnet("Nora"), zone("No viene"));
    expect(placeOf("Nora")).toBe("out");
  });

  test("a bench magnet dragged onto a free slot is placed; onto a pitch magnet it exchanges", () => {
    renderEditor();
    place("Marta", "portero");
    callUp("Lola");
    callUp("Nora");
    drag(magnet("Lola"), freeSlot("delantero"));
    expect(slotOf("Lola")).toBe("fwd-1");
    drag(magnet("Nora"), magnet("Marta"));
    expect(slotOf("Nora")).toBe("gk");
    expect(placeOf("Marta")).toBe("bench");
  });

  test("a pitch magnet dragged onto another pitch magnet swaps them with no bar (S43)", () => {
    renderEditor();
    place("Marta", "portero");
    place("Nora", "delantero");
    drag(magnet("Marta"), magnet("Nora"));
    expect(slotOf("Marta")).toBe("fwd-1");
    expect(slotOf("Nora")).toBe("gk");
    expect(swapBar()).not.toBeInTheDocument();
  });

  test("a «No viene» magnet dragged onto an occupied slot takes it and the occupant goes to the bench (R-C1b)", () => {
    renderEditor();
    place("Marta", "portero");
    drag(magnet("Lola"), magnet("Marta"));
    expect(slotOf("Lola")).toBe("gk");
    expect(placeOf("Marta")).toBe("bench");
    expect(within(zone("Banquillo")).getByRole("button", { name: /^Marta,/ })).toBeInTheDocument();
    expect(screen.getByText("Titulares: 1 de 7 · Convocados: 2")).toBeInTheDocument();
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });

  test("refused drops change nothing: a list onto its own list, «No viene» onto a bench magnet", () => {
    renderEditor();
    place("Marta", "portero");
    callUp("Nora");
    drag(magnet("Nora"), zone("Banquillo"));
    expect(placeOf("Nora")).toBe("bench");
    drag(magnet("Lola"), magnet("Nora"));
    expect(placeOf("Lola")).toBe("out");
    expect(placeOf("Nora")).toBe("bench");
    expect(slotOf("Marta")).toBe("gk");
    drag(magnet("Lola"), zone("No viene"));
    expect(placeOf("Lola")).toBe("out");
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });
});

describe("LineupEditor with a stored lineup (S29, S29b, S31)", () => {
  beforeEach(() => {
    recordLiveEventAction.mockReset();
    push.mockReset();
  });

  const SQUAD = Array.from({ length: 10 }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Jugador${index + 1}`,
    number: index + 1,
    guest: false,
    ...(index === 0 ? { position: "GK" as const } : {}),
  }));
  const ids = (count: number) => SQUAD.slice(0, count).map((player) => player.id);

  test("a legacy lineup opens auto-placed in the default formation, bench as stored, and records nothing (S29)", () => {
    renderEditor({ candidates: SQUAD, initial: { starters: ids(7), bench: ["p8"] } });
    expect(screen.getByLabelText("Formación")).toHaveValue("f7-3-2-1");
    expect(slotOf("Jugador1")).toBe("gk");
    for (const name of ["Jugador2", "Jugador3", "Jugador4", "Jugador5", "Jugador6", "Jugador7"]) expect(placeOf(name)).toBe("pitch");
    expect(placeOf("Jugador8")).toBe("bench");
    expect(placeOf("Jugador9")).toBe("out");
    expect(screen.getByText("Titulares: 7 de 7 · Convocados: 8")).toBeInTheDocument();
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });

  test("a legacy lineup with nine starters sends the two extras to the bench (S29b)", () => {
    renderEditor({ candidates: SQUAD, initial: { starters: ids(9), bench: [] } });
    expect(SQUAD.slice(0, 9).filter((player) => placeOf(player.name) === "pitch")).toHaveLength(7);
    expect(SQUAD.slice(0, 9).filter((player) => placeOf(player.name) === "bench")).toHaveLength(2);
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });

  test("a stored pair opens as it was saved", () => {
    renderEditor({
      candidates: SQUAD,
      initial: { starters: ["p1", "p2"], bench: ["p3"], formationId: "f7-2-3-1", slots: [{ slotId: "gk", playerId: "p1" }, { slotId: "mid-3", playerId: "p2" }] },
    });
    expect(screen.getByLabelText("Formación")).toHaveValue("f7-2-3-1");
    expect(slotOf("Jugador2")).toBe("mid-3");
    expect(placeOf("Jugador3")).toBe("bench");
  });

  test("changing the formation remaps the placed players: nobody is lost, bench and «No viene» stay (S31)", () => {
    renderEditor({ candidates: SQUAD, initial: { starters: ids(7), bench: ["p8"] } });
    fireEvent.change(screen.getByLabelText("Formación"), { target: { value: "f7-2-3-1" } });
    expect(screen.getByLabelText("Formación")).toHaveValue("f7-2-3-1");
    expect(slotOf("Jugador1")).toBe("gk");
    expect(SQUAD.slice(0, 7).filter((player) => placeOf(player.name) === "pitch")).toHaveLength(7);
    expect(placeOf("Jugador8")).toBe("bench");
    expect(placeOf("Jugador9")).toBe("out");
  });

  test("a full pitch has no free slot: a bench player can only exchange (S32)", () => {
    renderEditor({ candidates: SQUAD, initial: { starters: ids(7), bench: ["p8"] } });
    expect(document.querySelectorAll("[data-free-slot]")).toHaveLength(0);
    press("Jugador8");
    press("Jugador1");
    expect(slotOf("Jugador8")).toBe("gk");
    expect(placeOf("Jugador1")).toBe("bench");
  });

  test("fewer starters than slots is only a notice, with free slots visible and saving enabled (S33)", () => {
    renderEditor({ candidates: SQUAD, initial: { starters: ids(5), bench: [] } });
    expect(screen.getByText("El formato pide 7 titulares. Puedes guardar igualmente.")).toBeInTheDocument();
    expect(document.querySelectorAll("[data-free-slot]")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Guardar alineación" })).toBeEnabled();
  });

  test("a format with no formation says so instead of an editor", () => {
    renderEditor({ format: { ...FORMAT, playersOnField: 2 } });
    expect(screen.getByRole("alert")).toHaveTextContent("No hay formaciones para este formato de partido.");
    expect(screen.queryByRole("button", { name: "Guardar alineación" })).not.toBeInTheDocument();
  });
});

describe("LineupEditor save (S30, S34, S35, R-C7)", () => {
  beforeEach(() => {
    recordLiveEventAction.mockReset();
    push.mockReset();
  });

  test("saving sends one lineup-set with the pair, starters and bench in squad order, and opens the console (S30)", async () => {
    recordLiveEventAction.mockResolvedValue({ ok: true, log: [] });
    renderEditor();
    place("Pablo", "delantero");
    callUp("Lola");
    place("Marta", "portero");
    save();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/equipos/t1/partidos/m1/directo"));
    expect(recordLiveEventAction).toHaveBeenCalledTimes(1);
    const sent = recordLiveEventAction.mock.calls[0]![0];
    expect(sent).toMatchObject({
      teamId: "t1",
      matchId: "m1",
      event: {
        type: "lineup-set",
        starters: ["a", "g"],
        bench: ["c"],
        formationId: "f7-3-2-1",
        slots: [
          { slotId: "gk", playerId: "a" },
          { slotId: "fwd-1", playerId: "g" },
        ],
      },
    });
    expect(sent.event.id).toEqual(expect.any(String));
    expect(sent.event.at).toEqual(expect.any(Number));
  });

  test("a rejected save shows the message, keeps the board, and the retry resends the very same event (R-C7, S34)", async () => {
    recordLiveEventAction
      .mockResolvedValueOnce({ ok: false, code: "no-disponible", message: "No se ha podido completar la operación.", retryable: true })
      .mockResolvedValueOnce({ ok: true, log: [] });
    renderEditor();
    place("Marta", "portero");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha podido completar la operación.");
    expect(push).not.toHaveBeenCalled();
    expect(slotOf("Marta")).toBe("gk");

    save();
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(recordLiveEventAction.mock.calls[1]![0].event).toEqual(recordLiveEventAction.mock.calls[0]![0].event);
  });

  test("a different placement, or formation, after a failure makes a new event (S35)", async () => {
    recordLiveEventAction.mockResolvedValue({ ok: false, code: "no-disponible", message: "x", retryable: true });
    renderEditor();
    place("Marta", "portero");
    save();
    await screen.findByRole("alert");
    press("Marta");
    fireEvent.click(freeSlot("delantero"));
    save();
    await waitFor(() => expect(recordLiveEventAction).toHaveBeenCalledTimes(2));
    await screen.findByRole("alert");
    fireEvent.change(screen.getByLabelText("Formación"), { target: { value: "f7-2-3-1" } });
    save();
    await waitFor(() => expect(recordLiveEventAction).toHaveBeenCalledTimes(3));
    const [first, second, third] = recordLiveEventAction.mock.calls.map((call) => call[0].event.id);
    expect(new Set([first, second, third]).size).toBe(3);
  });

  test("a guest added later shows up in «No viene» without losing the placements made", () => {
    const { rerender } = renderEditor();
    place("Marta", "portero");
    rerender(
      <LineupEditor
        teamId="t1"
        matchId="m1"
        format={FORMAT}
        candidates={[...CANDIDATES, { id: "n", name: "Nuevo", number: null, guest: true }]}
        initial={null}
      />,
    );
    expect(slotOf("Marta")).toBe("gk");
    expect(placeOf("Nuevo")).toBe("out");
  });
});

describe("LineupEditor claim fence (PD-4, S47.3, S47.4)", () => {
  beforeEach(() => {
    recordLiveEventAction.mockReset();
    readRecordingFence.mockReset().mockResolvedValue(null);
    push.mockReset();
  });

  test("a device that holds the claim sends its token with the save (S47.3)", async () => {
    readRecordingFence.mockResolvedValue({ deviceId: "dev-1", epoch: 3 });
    recordLiveEventAction.mockResolvedValue({ ok: true, log: [] });
    renderEditor();
    place("Marta", "portero");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(readRecordingFence).toHaveBeenCalledWith("m1");
    expect(recordLiveEventAction.mock.calls[0]![0]).toMatchObject({ teamId: "t1", matchId: "m1", fence: { deviceId: "dev-1", epoch: 3 } });
  });

  test("the token follows the claim: another epoch, another fence", async () => {
    readRecordingFence.mockResolvedValue({ deviceId: "dev-1", epoch: 9 });
    recordLiveEventAction.mockResolvedValue({ ok: true, log: [] });
    renderEditor();
    place("Marta", "portero");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(recordLiveEventAction.mock.calls[0]![0].fence).toEqual({ deviceId: "dev-1", epoch: 9 });
  });

  test("with no claim held on this device it sends no token at all (an unclaimed match accepts it)", async () => {
    recordLiveEventAction.mockResolvedValue({ ok: true, log: [] });
    renderEditor();
    place("Marta", "portero");
    save();
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(recordLiveEventAction.mock.calls[0]![0]).not.toHaveProperty("fence");
  });

  test("a match claimed by another device is refused: the editor says so, keeps the board and does not open the console (S47.4)", async () => {
    recordLiveEventAction.mockResolvedValue({ ok: false, code: "partido-reservado", message: "Otro dispositivo está registrando este partido.", retryable: false });
    renderEditor();
    place("Marta", "portero");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Otro dispositivo está registrando este partido.");
    expect(push).not.toHaveBeenCalled();
    expect(slotOf("Marta")).toBe("gk");
  });

  test("reads the claim again on every save, so a claim taken meanwhile is used", async () => {
    recordLiveEventAction.mockResolvedValueOnce({ ok: false, code: "no-disponible", message: "x", retryable: true }).mockResolvedValueOnce({ ok: true, log: [] });
    renderEditor();
    place("Marta", "portero");
    save();
    await screen.findByRole("alert");
    readRecordingFence.mockResolvedValue({ deviceId: "dev-1", epoch: 5 });
    save();
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(recordLiveEventAction.mock.calls[0]![0]).not.toHaveProperty("fence");
    expect(recordLiveEventAction.mock.calls[1]![0].fence).toEqual({ deviceId: "dev-1", epoch: 5 });
  });
});
