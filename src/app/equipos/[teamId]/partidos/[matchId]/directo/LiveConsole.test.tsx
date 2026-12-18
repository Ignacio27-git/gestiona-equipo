import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { LiveActionResult } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import type { MatchEvent, RecordedEvent } from "@/domain/match";

const { recordLiveEventAction, renderMinutesReportPdf } = vi.hoisted(() => ({ recordLiveEventAction: vi.fn(), renderMinutesReportPdf: vi.fn() }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => ({ recordLiveEventAction }));
vi.mock("@/infrastructure/pdf", () => ({ renderMinutesReportPdf }));
vi.mock("@/app/_pwa/OfflineWarmup", () => ({
  OfflineWarmup: ({ revision }: { revision?: number }) => <span data-testid="offline-warmup" data-revision={revision ?? ""} />,
}));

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

const REPORT_META = { date: "2026-12-13", kickoffAt: null, round: 7, competition: "Liga" };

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
      reportMeta={REPORT_META}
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
    renderMinutesReportPdf.mockReset();
    renderMinutesReportPdf.mockResolvedValue(new Blob(["%PDF-1.3"], { type: "application/pdf" }));
  });
  afterEach(() => vi.useRealTimers());

  test("asks to renew the offline copy with the length of the log, so each recorded event re-warms it", async () => {
    fakeServer([LINEUP, START]);
    renderConsole([LINEUP, START]);
    expect(screen.getByTestId("offline-warmup")).toHaveAttribute("data-revision", "2");

    fireEvent.click(screen.getByRole("button", { name: "Pausar el reloj" }));
    await screen.findByRole("button", { name: "Reanudar el reloj" });

    expect(screen.getByTestId("offline-warmup")).toHaveAttribute("data-revision", "3");
  });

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

  test("a started match offers no guest or bench-add controls (S4.20, S2.6)", () => {
    renderConsole([LINEUP, START]);
    expect(screen.queryByRole("button", { name: /invitado|añadir jugador/i })).not.toBeInTheDocument();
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

  describe("goals and corrections (step 1.9)", () => {
    const FULL_TIME: RecordedEvent[] = [
      LINEUP,
      START,
      { id: "e1", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 },
      { id: "s2", at: T0 + 25 * MIN, type: "period-started", sequence: 4 },
      { id: "e2", at: T0 + 45 * MIN, type: "period-ended", sequence: 5 },
    ];
    const lastEvent = () => recordLiveEventAction.mock.calls.at(-1)![0].event as Record<string, unknown>;
    const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

    test("«Gol nuestro» opens the scorer picker with focus inside; one tap records the goal with no manual minute (MG1.2)", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Gol nuestro" }));
      const picker = screen.getByRole("group", { name: "¿Quién ha marcado?" });
      expect(within(picker).getByRole("group", { name: "En el campo" })).toBeInTheDocument();
      expect(picker.contains(document.activeElement)).toBe(true);
      expect(recordLiveEventAction).not.toHaveBeenCalled();

      fireEvent.click(within(picker).getByRole("button", { name: "10 · Marta" }));
      await waitFor(() => expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A1–0Betis"));
      expect(sentTypes()).toEqual(["goal-scored"]);
      expect(lastEvent()).toMatchObject({ type: "goal-scored", scorer: "a" });
      expect(lastEvent()).not.toHaveProperty("minute");
      expect(screen.queryByRole("group", { name: "¿Quién ha marcado?" })).not.toBeInTheDocument();
    });

    test("cancelling the scorer picker records nothing", () => {
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Gol nuestro" }));
      fireEvent.click(within(screen.getByRole("group", { name: "¿Quién ha marcado?" })).getByRole("button", { name: "Cancelar" }));
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: "¿Quién ha marcado?" })).not.toBeInTheDocument();
    });

    test("«Autogol del rival» records our goal as an opponent own goal", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Gol nuestro" }));
      fireEvent.click(screen.getByRole("button", { name: "Autogol del rival" }));
      await waitFor(() => expect(sentTypes()).toEqual(["goal-scored"]));
      expect(lastEvent()).toMatchObject({ type: "goal-scored", opponentOwnGoal: true });
      expect(lastEvent()).not.toHaveProperty("scorer");
    });

    test("«Gol del rival» records one opponent goal in a single tap (MG1.1)", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Gol del rival" }));
      await waitFor(() => expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A0–1Betis"));
      expect(sentTypes()).toEqual(["opponent-goal-scored"]);
      expect(lastEvent()).not.toHaveProperty("minute");
    });

    test("a goal by a bench player is recorded and warns in Avisos (MG1.4)", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Gol nuestro" }));
      fireEvent.click(screen.getByRole("button", { name: "7 · Lola" }));
      const warnings = await screen.findByRole("region", { name: "Avisos" });
      expect(warnings).toHaveTextContent("El autor del gol no estaba en el campo.");
      expect(sentTypes()).toEqual(["goal-scored"]);
    });

    test("before kickoff the goal buttons and the correction forms are disabled", () => {
      renderConsole([LINEUP], T0);
      expect(screen.getByRole("button", { name: "Gol nuestro" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Gol del rival" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Añadir cambio olvidado" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Añadir gol olvidado" })).toBeDisabled();
    });

    test("a pending failed save disables the goal buttons until Retry (R4.17)", async () => {
      fakeServer([LINEUP, START]);
      recordLiveEventAction.mockResolvedValueOnce({ ok: false, code: "no-disponible", message: "No se ha podido completar la operación.", retryable: true });
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Gol del rival" }));
      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Gol del rival" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Gol nuestro" })).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Gol del rival" })).toBeEnabled());
      expect(recordLiveEventAction.mock.calls[1]![0].event).toEqual(recordLiveEventAction.mock.calls[0]![0].event);
    });

    test("a forgotten substitution: form, confirm bar with the minute, one late-substitution recorded (MC7.1)", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Añadir cambio olvidado" }));
      const form = screen.getByRole("group", { name: "Añadir cambio olvidado" });
      expect(form).toBeInTheDocument();
      expect(within(form).queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();
      choose("Sale", "a");
      choose("Entra", "c");
      fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "5" } });
      const bar = within(form).getByRole("group", { name: "Confirmar el cambio" });
      expect(bar).toHaveTextContent("Sale Marta · Entra Lola");
      expect(bar).toHaveTextContent("Periodo 1, minuto 5");
      expect(recordLiveEventAction).not.toHaveBeenCalled();

      fireEvent.click(within(bar).getByRole("button", { name: "Cambio" }));
      await waitFor(() => expect(sentTypes()).toEqual(["late-substitution"]));
      expect(lastEvent()).toMatchObject({ type: "late-substitution", outPlayerId: "a", inPlayerId: "c", minute: { period: 1, minute: 5 } });
      expect(screen.queryByRole("group", { name: "Añadir cambio olvidado" })).not.toBeInTheDocument();
      await waitFor(() => expect(magnet("Lola")).toHaveAccessibleName(/en el campo/));
    });

    test("the late substitution confirm bar previews warnings and still records (MC7.2)", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Añadir cambio olvidado" }));
      choose("Sale", "a");
      choose("Entra", "c");
      choose("Periodo", "2");
      fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "3" } });
      expect(screen.getByRole("status")).toHaveTextContent("no se ha jugado o no existe");
      fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
      await waitFor(() => expect(sentTypes()).toEqual(["late-substitution"]));
    });

    test("cancelling the late substitution appends nothing and closes the form (MC7.3)", () => {
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Añadir cambio olvidado" }));
      choose("Sale", "a");
      choose("Entra", "c");
      fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "5" } });
      fireEvent.click(within(screen.getByRole("group", { name: "Confirmar el cambio" })).getByRole("button", { name: "Cancelar" }));
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: "Añadir cambio olvidado" })).not.toBeInTheDocument();
    });

    test("a late substitution refused for good shows Discard, and no new correction can be added until then", async () => {
      fakeServer([LINEUP, START]);
      recordLiveEventAction.mockResolvedValueOnce({ ok: false, code: "no-permitido", message: "Esa acción no está permitida.", retryable: false });
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Añadir cambio olvidado" }));
      choose("Sale", "a");
      choose("Entra", "c");
      fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "5" } });
      fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
      expect(await screen.findByRole("button", { name: "Descartar" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Añadir cambio olvidado" })).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Añadir cambio olvidado" })).toBeEnabled());
    });

    test("a forgotten goal: side, scorer, period and minute are recorded with the manual minute and warn at that minute (MG7.3)", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Añadir gol olvidado" }));
      const form = screen.getByRole("group", { name: "Añadir gol olvidado" });
      fireEvent.click(within(form).getByRole("button", { name: "7 · Lola" }));
      fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "4" } });
      const bar = within(form).getByRole("group", { name: "Confirmar el gol" });
      expect(bar).toHaveTextContent("Periodo 1, minuto 4");
      expect(within(bar).getByRole("status")).toHaveTextContent("El autor del gol no estaba en el campo.");

      fireEvent.click(within(bar).getByRole("button", { name: "Añadir gol" }));
      await waitFor(() => expect(sentTypes()).toEqual(["goal-scored"]));
      expect(lastEvent()).toMatchObject({ type: "goal-scored", scorer: "c", minute: { period: 1, minute: 4 } });
      expect(screen.queryByRole("group", { name: "Añadir gol olvidado" })).not.toBeInTheDocument();
    });

    test("a forgotten rival goal is recorded with its minute", async () => {
      fakeServer([LINEUP, START]);
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Añadir gol olvidado" }));
      fireEvent.click(screen.getByRole("radio", { name: "Gol del rival" }));
      fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "9" } });
      fireEvent.click(screen.getByRole("button", { name: "Añadir gol" }));
      await waitFor(() => expect(sentTypes()).toEqual(["opponent-goal-scored"]));
      expect(lastEvent()).toMatchObject({ minute: { period: 1, minute: 9 } });
    });

    test("cancelling the forgotten goal appends nothing", () => {
      renderConsole([LINEUP, START]);
      fireEvent.click(screen.getByRole("button", { name: "Añadir gol olvidado" }));
      fireEvent.click(within(screen.getByRole("group", { name: "Añadir gol olvidado" })).getAllByRole("button", { name: "Cancelar" })[0]!);
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      expect(screen.queryByRole("group", { name: "Añadir gol olvidado" })).not.toBeInTheDocument();
    });

    test("the corrections list voids a goal with «Anular» and restores it with «Recuperar» (MC8.1)", async () => {
      const log: RecordedEvent[] = [LINEUP, START, { id: "g1", at: T0 + 5 * MIN, type: "goal-scored", scorer: "a", sequence: 3 }];
      fakeServer(log);
      renderConsole(log);
      expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A1–0Betis");
      fireEvent.click(screen.getByRole("button", { name: /^Anular: Gol de Marta/ }));
      await waitFor(() => expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A0–0Betis"));
      expect(lastEvent()).toMatchObject({ type: "void", targetId: "g1" });
      const voidId = lastEvent().id as string;

      fireEvent.click(await screen.findByRole("button", { name: /^Recuperar: Gol de Marta/ }));
      await waitFor(() => expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A1–0Betis"));
      expect(lastEvent()).toMatchObject({ type: "void", targetId: voidId });
      expect(sentTypes()).toEqual(["void", "void"]);
    });

    test("after the implicit end clock and live substitutions are off while goals, late forms and corrections stay (LM3.2)", async () => {
      const log: RecordedEvent[] = [...FULL_TIME, { id: "g1", at: T0 + 30 * MIN, type: "goal-scored", scorer: "a", sequence: 6 }];
      fakeServer(log);
      renderConsole(log, T0 + 46 * MIN);
      expect(screen.getByText("Partido terminado")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Reanudar el reloj" })).toBeDisabled();
      fireEvent.click(magnet("Marta"));
      expect(screen.queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();

      expect(screen.getByRole("button", { name: "Gol nuestro" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Gol del rival" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Añadir cambio olvidado" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Añadir gol olvidado" })).toBeEnabled();

      fireEvent.click(screen.getByRole("button", { name: /^Anular: Gol de Marta/ }));
      await waitFor(() => expect(sentTypes()).toEqual(["void"]));
    });

    test("a late goal after the end records without any clock warning (MG7.1)", async () => {
      fakeServer(FULL_TIME);
      renderConsole(FULL_TIME, T0 + 46 * MIN);
      fireEvent.click(screen.getByRole("button", { name: "Añadir gol olvidado" }));
      fireEvent.click(within(screen.getByRole("group", { name: "Añadir gol olvidado" })).getByRole("button", { name: "10 · Marta" }));
      fireEvent.change(screen.getByLabelText("Minuto"), { target: { value: "12" } });
      expect(within(screen.getByRole("group", { name: "Confirmar el gol" })).queryByRole("status")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Añadir gol" }));
      await waitFor(() => expect(sentTypes()).toEqual(["goal-scored"]));
      expect(screen.queryByRole("region", { name: "Avisos" })).not.toBeInTheDocument();
      expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A1–0Betis");
    });

    test("the period-end undo stays available next to the corrections", () => {
      const log: RecordedEvent[] = [LINEUP, START, { id: "end", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 }];
      renderConsole(log, T0 + 21 * MIN);
      expect(screen.getByRole("button", { name: "Deshacer" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Gol del rival" })).toBeEnabled();
    });
  });

  describe("minutes report (step 1.10)", () => {
    const FULL_TIME: RecordedEvent[] = [
      LINEUP,
      START,
      { id: "e1", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 },
      { id: "s2", at: T0 + 25 * MIN, type: "period-started", sequence: 4 },
      { id: "e2", at: T0 + 45 * MIN, type: "period-ended", sequence: 5 },
    ];

    test("no report button while the match is in progress, even between periods (S2.12a)", () => {
      renderConsole([LINEUP, START]);
      expect(screen.queryByRole("button", { name: "Descargar PDF" })).not.toBeInTheDocument();
      cleanup();

      renderConsole([LINEUP, START, { id: "end", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 }], T0 + 21 * MIN);
      expect(screen.queryByRole("button", { name: "Descargar PDF" })).not.toBeInTheDocument();
      expect(renderMinutesReportPdf).not.toHaveBeenCalled();
    });

    test("after the implicit end the report is generated from the log, under Minutos (S2.12b)", async () => {
      renderConsole(FULL_TIME, T0 + 46 * MIN);

      const section = screen.getByRole("region", { name: "Minutos" });
      expect(await within(section).findByRole("button", { name: "Descargar PDF" })).toBeEnabled();
      expect(renderMinutesReportPdf).toHaveBeenCalledTimes(1);
      expect(renderMinutesReportPdf.mock.calls[0]?.[0]).toMatchObject({
        title: "Informe de minutos",
        scoreLine: "Benjamín A 0 – 0 Betis",
        details: ["domingo, 13 de diciembre de 2026", "Liga · Jornada 7"],
        fileName: "benjamin-a-vs-betis-2026-12-13.pdf",
      });
    });

    test("a correction after the end generates the report again with the new score (S2.12c)", async () => {
      fakeServer(FULL_TIME);
      renderConsole(FULL_TIME, T0 + 46 * MIN);
      await screen.findByRole("button", { name: "Descargar PDF" });

      fireEvent.click(screen.getByRole("button", { name: "Gol del rival" }));

      await waitFor(() => expect(renderMinutesReportPdf).toHaveBeenCalledTimes(2));
      expect(renderMinutesReportPdf.mock.calls[1]?.[0]).toMatchObject({ scoreLine: "Benjamín A 0 – 1 Betis" });
      expect(await screen.findByRole("button", { name: "Descargar PDF" })).toBeEnabled();
    });

    test("the report button goes away if a correction reopens the match", async () => {
      const log: RecordedEvent[] = [...FULL_TIME];
      fakeServer(log);
      renderConsole(log, T0 + 46 * MIN);
      await screen.findByRole("button", { name: "Descargar PDF" });

      fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));

      await waitFor(() => expect(screen.queryByRole("button", { name: "Descargar PDF" })).not.toBeInTheDocument());
    });
  });

  describe("formation pitch before and after kickoff (S28, S33, S36)", () => {
    const F7 = { ...FORMAT, playersOnField: 7 };
    const SQUAD = Array.from({ length: 9 }, (_, index) => ({
      id: `p${index + 1}`,
      name: `Jugador${index + 1}`,
      number: index + 1,
      goalkeeper: index === 0,
      guest: false,
    }));
    const SLOT_IDS = ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"];
    const STARTERS = SQUAD.slice(0, 7).map((player) => player.id);
    const WITH_FORMATION: RecordedEvent = {
      id: "lf",
      at: T0,
      type: "lineup-set",
      starters: STARTERS,
      bench: ["p8", "p9"],
      formationId: "f7-3-2-1",
      slots: SLOT_IDS.map((slotId, index) => ({ slotId, playerId: STARTERS[index]! })),
      sequence: 1,
    };
    const LEGACY_F7: RecordedEvent = { id: "ll", at: T0, type: "lineup-set", starters: STARTERS, bench: ["p8", "p9"], sequence: 1 };
    const slotOf = (name: string) => magnet(name).closest("li")?.getAttribute("data-slot");
    const renderF7 = (log: RecordedEvent[], renderedAt = T0) => renderConsole(log, renderedAt, { format: F7, roster: SQUAD });

    test("a formation lineup before kickoff puts each starter in their slot (S36)", () => {
      renderF7([WITH_FORMATION]);
      expect(screen.getByRole("list", { name: "Alineación en el campo" })).toBeInTheDocument();
      expect(slotOf("Jugador1")).toBe("gk");
      expect(slotOf("Jugador5")).toBe("mid-1");
      expect(slotOf("Jugador7")).toBe("fwd-1");
      expect(magnet("Jugador8")).toHaveAccessibleName(/en el banquillo/);
    });

    test("the pitch is read-only: a tap selects nothing and shows no bar (S36)", () => {
      renderF7([WITH_FORMATION]);
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador8"));
      expect(magnet("Jugador2")).toHaveAttribute("aria-pressed", "false");
      expect(magnet("Jugador8")).toHaveAttribute("aria-pressed", "false");
      expect(screen.queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();
      expect(document.querySelectorAll("[data-free-slot]")).toHaveLength(0);
      expect(recordLiveEventAction).not.toHaveBeenCalled();
    });

    const dragOnto = (source: HTMLElement, over: Element) => {
      const original = document.elementFromPoint;
      document.elementFromPoint = () => over;
      fireEvent.pointerDown(source, { pointerId: 1, clientX: 0, clientY: 0, button: 0, isPrimary: true });
      fireEvent.pointerMove(source, { pointerId: 1, clientX: 30, clientY: 30 });
      fireEvent.pointerUp(source, { pointerId: 1, clientX: 40, clientY: 40 });
      document.elementFromPoint = original;
    };

    test("the pre-kickoff drag of 1.8 still works: a bench magnet dropped on a pitch magnet prepares the substitution (S36)", () => {
      renderF7([WITH_FORMATION]);
      dragOnto(magnet("Jugador8"), magnet("Jugador2"));
      const bar = screen.getByRole("group", { name: "Confirmar el cambio" });
      expect(bar).toHaveTextContent("Sale Jugador2");
      expect(bar).toHaveTextContent("Entra Jugador8");
      expect(recordLiveEventAction).not.toHaveBeenCalled();
    });

    test("and the reverse: a pitch magnet dropped on a bench magnet prepares the same substitution; pitch onto pitch drafts nothing", () => {
      renderF7([WITH_FORMATION]);
      dragOnto(magnet("Jugador3"), magnet("Jugador4"));
      expect(screen.queryByRole("group", { name: "Confirmar el cambio" })).not.toBeInTheDocument();
      dragOnto(magnet("Jugador3"), magnet("Jugador9"));
      const bar = screen.getByRole("group", { name: "Confirmar el cambio" });
      expect(bar).toHaveTextContent("Sale Jugador3");
      expect(bar).toHaveTextContent("Entra Jugador9");
    });

    test("a legacy lineup before kickoff shows the derived pitch, read-only and without any event (S28)", () => {
      renderF7([LEGACY_F7]);
      expect(screen.getByRole("list", { name: "Alineación en el campo" })).toBeInTheDocument();
      expect(magnet("Jugador1").closest("li")?.getAttribute("data-slot")).toBe("gk");
      expect(recordLiveEventAction).not.toHaveBeenCalled();
    });

    test("after kickoff the pitch keeps the slots and the two-tap substitution bench-to-pitch still works (S33)", () => {
      fakeServer([WITH_FORMATION]);
      renderF7([WITH_FORMATION, { id: "s7", at: T0, type: "period-started", sequence: 2 }], T0 + 5 * MIN);
      expect(screen.getByRole("list", { name: "Alineación en el campo" })).toBeInTheDocument();
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador8"));
      expect(screen.getByRole("group", { name: "Confirmar el cambio" })).toHaveTextContent("Sale Jugador2");
    });
  });

  test("a log the projection cannot read shows a message instead of the console", () => {
    const broken: RecordedEvent[] = [LINEUP, { id: "p", at: T0, type: "period-started", sequence: 2 }, { id: "p", at: T0, type: "period-started", sequence: 3 }];
    renderConsole(broken);
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido leer el partido");
  });
});
