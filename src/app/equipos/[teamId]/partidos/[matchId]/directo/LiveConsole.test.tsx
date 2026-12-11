import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { LiveActionResult } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import type { MatchEvent, RecordedEvent } from "@/domain/match";

const { recordLiveEventAction } = vi.hoisted(() => ({ recordLiveEventAction: vi.fn() }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => ({ recordLiveEventAction }));

import { LiveConsole } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/LiveConsole";

const MIN = 60_000;
const T0 = 1_800_000_000_000;
const FORMAT = {
  playersOnField: 2,
  periods: 2,
  periodMinutes: 20,
  substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" as const } },
};
const ROSTER = [
  { id: "a", name: "Marta", number: 10, goalkeeper: false, guest: false },
  { id: "b", name: "Nora", number: 1, goalkeeper: true, guest: false },
  { id: "c", name: "Lola", number: 7, goalkeeper: false, guest: false },
  { id: "d", name: "Pablo", number: null, goalkeeper: false, guest: false },
];
const LINEUP: RecordedEvent = { id: "l", at: T0, type: "lineup-set", starters: ["a", "b"], bench: ["c", "d"], sequence: 1 };
const START: RecordedEvent = { id: "s", at: T0, type: "period-started", sequence: 2 };

/** A tiny stand-in for the server: stores what it is sent and answers with the whole log. */
function fakeServer(initial: RecordedEvent[]) {
  const stored = [...initial];
  recordLiveEventAction.mockImplementation(async (input: { event: MatchEvent }): Promise<LiveActionResult> => {
    if (!stored.some((event) => event.id === input.event.id)) stored.push({ ...input.event, sequence: stored.length + 1 } as RecordedEvent);
    return { ok: true, log: [...stored] };
  });
  return stored;
}

function renderConsole(log: RecordedEvent[], renderedAt = T0 + 12 * MIN + 30_000, extra: Partial<React.ComponentProps<typeof LiveConsole>> = {}) {
  return render(
    <LiveConsole
      teamId="t1"
      matchId="m1"
      ownName="Benjamín A"
      opponent="Betis"
      isHome
      format={FORMAT}
      roster={ROSTER}
      initialLog={log}
      renderedAt={renderedAt}
      {...extra}
    />,
  );
}

const sentTypes = () => recordLiveEventAction.mock.calls.map((call) => (call[0] as { event: MatchEvent }).event.type);
const magnet = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name},`) });

describe("LiveConsole", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0 + 12 * MIN + 30_000);
    recordLiveEventAction.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  test("shows the score, the clock derived from the log, and the players with their minutes (S4.2)", () => {
    renderConsole([LINEUP, START]);
    expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A0–0Betis");
    expect(screen.getByText("12:30")).toBeInTheDocument();
    expect(magnet("Marta")).toHaveAccessibleName(/12 minutos.*en el campo/);
    expect(magnet("Lola")).toHaveAccessibleName(/0 minutos.*en el banquillo/);
    expect(screen.getByRole("button", { name: "Pausar el reloj" })).toBeEnabled();
  });

  test("a guest without a number is listed with a dash", () => {
    renderConsole([LINEUP, START]);
    expect(magnet("Pablo")).toHaveAccessibleName(/sin dorsal/);
  });

  test("pause and resume append one event each and the clock stops and goes on (S4.3)", async () => {
    fakeServer([LINEUP, START]);
    renderConsole([LINEUP, START]);
    fireEvent.click(screen.getByRole("button", { name: "Pausar el reloj" }));
    expect(await screen.findByRole("button", { name: "Reanudar el reloj" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reanudar el reloj" }));
    expect(await screen.findByRole("button", { name: "Pausar el reloj" })).toBeInTheDocument();
    expect(sentTypes()).toEqual(["clock-paused", "clock-resumed"]);
    const sent = recordLiveEventAction.mock.calls[0]![0] as { teamId: string; matchId: string; event: MatchEvent };
    expect(sent).toMatchObject({ teamId: "t1", matchId: "m1" });
    expect(sent.event.id).toEqual(expect.any(String));
    expect(sent.event.at).toBe(T0 + 12 * MIN + 30_000);
  });

  test("before kickoff the lineup shows and «Empezar partido» appends the period start (R4.4)", async () => {
    fakeServer([LINEUP]);
    renderConsole([LINEUP], T0);
    expect(screen.getByRole("button", { name: "Reanudar el reloj" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Cambiar la alineación" })).toHaveAttribute("href", "/equipos/t1/partidos/m1/alineacion");
    fireEvent.click(screen.getByRole("button", { name: "Empezar partido" }));
    expect(await screen.findByRole("button", { name: "Terminar periodo" })).toBeInTheDocument();
    expect(sentTypes()).toEqual(["period-started"]);
    expect(screen.queryByRole("link", { name: "Cambiar la alineación" })).not.toBeInTheDocument();
  });

  test("a two-tap substitution, pitch then bench, confirmed with «Cambio» appends one event (S4.8)", async () => {
    fakeServer([LINEUP, START]);
    renderConsole([LINEUP, START]);
    fireEvent.click(magnet("Marta"));
    expect(magnet("Marta")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(magnet("Lola"));
    const bar = screen.getByRole("group", { name: "Confirmar el cambio" });
    expect(bar).toHaveTextContent("Sale Marta");
    expect(bar).toHaveTextContent("Entra Lola");
    expect(recordLiveEventAction).not.toHaveBeenCalled();

    fireEvent.click(within(bar).getByRole("button", { name: "Cambio" }));
    await waitFor(() => expect(magnet("Marta")).toHaveAccessibleName(/en el banquillo/));
    expect(magnet("Lola")).toHaveAccessibleName(/en el campo/);
    expect(sentTypes()).toEqual(["substitution"]);
    expect(recordLiveEventAction.mock.calls[0]![0].event).toMatchObject({ outPlayerId: "a", inPlayerId: "c" });
    expect(screen.queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();
  });

  test("the same substitution works bench first, then pitch (S4.10)", async () => {
    fakeServer([LINEUP, START]);
    renderConsole([LINEUP, START]);
    fireEvent.click(magnet("Lola"));
    fireEvent.click(magnet("Marta"));
    fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
    await waitFor(() => expect(sentTypes()).toEqual(["substitution"]));
  });

  test("cancelling the substitution appends nothing and clears the selection", () => {
    renderConsole([LINEUP, START]);
    fireEvent.click(magnet("Marta"));
    fireEvent.click(magnet("Lola"));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(recordLiveEventAction).not.toHaveBeenCalled();
    expect(magnet("Marta")).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();
  });

  test("a reentry shows its warning in the confirm bar and the substitution is still recorded (S4.11, D-10)", async () => {
    const log: RecordedEvent[] = [
      LINEUP,
      START,
      { id: "x", at: T0 + 5 * MIN, type: "substitution", outPlayerId: "a", inPlayerId: "c", sequence: 3 },
    ];
    fakeServer(log);
    renderConsole(log);
    fireEvent.click(magnet("Marta"));
    fireEvent.click(magnet("Lola"));
    const bar = screen.getByRole("group", { name: "Confirmar el cambio" });
    expect(bar).toHaveTextContent("Sale Lola · Entra Marta");
    expect(screen.getByRole("status")).toHaveTextContent("vuelve a entrar");
    fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
    await waitFor(() => expect(sentTypes()).toEqual(["substitution"]));
  });

  test("dragging a bench magnet onto a pitch magnet selects the pair and still asks to confirm (S4.9)", () => {
    renderConsole([LINEUP, START]);
    const target = magnet("Marta");
    document.elementFromPoint = () => target;
    const lola = magnet("Lola");
    fireEvent.pointerDown(lola, { pointerId: 1, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(lola, { pointerId: 1, clientX: 40, clientY: 40 });
    fireEvent.pointerUp(lola, { pointerId: 1, clientX: 40, clientY: 40 });
    expect(screen.getByRole("group", { name: "Confirmar el cambio" })).toHaveTextContent("Sale Marta · Entra Lola");
    expect(recordLiveEventAction).not.toHaveBeenCalled();
  });

  test("ending the period asks first, then shows «Deshacer» and the next period can start (S4.4)", async () => {
    fakeServer([LINEUP, START]);
    renderConsole([LINEUP, START]);
    fireEvent.click(screen.getByRole("button", { name: "Terminar periodo" }));
    fireEvent.click(screen.getByRole("button", { name: "No, seguir" }));
    expect(recordLiveEventAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Terminar periodo" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, terminar" }));
    expect(await screen.findByRole("button", { name: "Deshacer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empezar periodo 2" })).toBeInTheDocument();
    expect(sentTypes()).toEqual(["period-ended"]);
  });

  test("«Deshacer» appends a void of that period end and leaves the clock paused (S4.5)", async () => {
    const log: RecordedEvent[] = [LINEUP, START, { id: "end", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 }];
    fakeServer(log);
    renderConsole(log, T0 + 21 * MIN);
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(await screen.findByRole("button", { name: "Reanudar el reloj" })).toBeEnabled();
    expect(recordLiveEventAction.mock.calls[0]![0].event).toMatchObject({ type: "void", targetId: "end" });
    expect(screen.queryByRole("button", { name: "Deshacer" })).not.toBeInTheDocument();
  });

  test("once the next period has started there is no «Deshacer» (S4.6)", () => {
    const log: RecordedEvent[] = [
      LINEUP,
      START,
      { id: "end", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 },
      { id: "s2", at: T0 + 25 * MIN, type: "period-started", sequence: 4 },
    ];
    renderConsole(log, T0 + 26 * MIN);
    expect(screen.queryByRole("button", { name: "Deshacer" })).not.toBeInTheDocument();
  });

  test("after the last period the match shows as finished and nothing can be changed (S4.7)", () => {
    const log: RecordedEvent[] = [
      LINEUP,
      START,
      { id: "e1", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 },
      { id: "s2", at: T0 + 25 * MIN, type: "period-started", sequence: 4 },
      { id: "e2", at: T0 + 45 * MIN, type: "period-ended", sequence: 5 },
    ];
    renderConsole(log, T0 + 46 * MIN);
    expect(screen.getByText("Partido terminado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reanudar el reloj" })).toBeDisabled();
    fireEvent.click(magnet("Marta"));
    expect(screen.queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deshacer" })).toBeInTheDocument();
  });

  test("a failed save shows the failure and retry resends the same event, exactly one event after success (S4.18)", async () => {
    const stored = fakeServer([LINEUP, START]);
    recordLiveEventAction.mockResolvedValueOnce({ ok: false, code: "no-disponible", message: "No se ha podido completar la operación.", retryable: true });
    renderConsole([LINEUP, START]);
    fireEvent.click(screen.getByRole("button", { name: "Pausar el reloj" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se ha podido completar la operación.");
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(stored).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(recordLiveEventAction).toHaveBeenCalledTimes(2);
    expect(recordLiveEventAction.mock.calls[1]![0].event).toEqual(recordLiveEventAction.mock.calls[0]![0].event);
    expect(stored.filter((event) => event.type === "clock-paused")).toHaveLength(1);
  });

  test("an owed player is marked with text and the dashed outline hook, and the legend explains it (S4.12, S4.14)", () => {
    const format = { ...FORMAT, playersOnField: 1 };
    renderConsole([LINEUP, START], T0 + 12 * MIN, { format });
    expect(magnet("Lola")).toHaveAttribute("data-owed");
    expect(magnet("Lola")).toHaveAccessibleName(/necesita minutos/);
    const legend = screen.getByText(/Contorno discontinuo/);
    expect(legend).toHaveTextContent("Contorno discontinuo y diferencia negativa");
    expect(legend).not.toHaveTextContent(/necesita minutos/);
  });

  test("the minutes table lists every called-up player (R4.11)", () => {
    renderConsole([LINEUP, START]);
    const table = screen.getByRole("table", { name: "Minutos de cada jugador" });
    expect(within(table).getAllByRole("row")).toHaveLength(1 + 4);
  });

  test("a started match offers no guest, bench-add or goal controls (S4.20, S2.6, S4.19)", () => {
    renderConsole([LINEUP, START]);
    expect(screen.queryByRole("button", { name: /invitado|añadir|gol/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  test("without the Wake Lock API a discreet hint shows and everything still works (S4.15)", () => {
    renderConsole([LINEUP, START]);
    expect(screen.getByText(/no puede mantener la pantalla encendida/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pausar el reloj" })).toBeEnabled();
  });

  test("the clock keeps advancing while it runs", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(T0 + 12 * MIN + 30_000);
    renderConsole([LINEUP, START]);
    act(() => void vi.advanceTimersByTime(5_000));
    expect(screen.getByText("12:35")).toBeInTheDocument();
  });

  test("a log the projection cannot read shows a message instead of the console", () => {
    const broken: RecordedEvent[] = [LINEUP, { id: "p", at: T0, type: "period-started", sequence: 2 }, { id: "p", at: T0, type: "period-started", sequence: 3 }];
    renderConsole(broken);
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido leer el partido");
  });
});
