import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { LiveActionResult } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import { formationsFor } from "@/application/team/presentation";
import type { MatchEvent, RecordedEvent } from "@/domain/match";

const { recordLiveEventAction, renderMinutesReportPdf } = vi.hoisted(() => ({ recordLiveEventAction: vi.fn(), renderMinutesReportPdf: vi.fn() }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => ({ recordLiveEventAction }));
vi.mock("@/infrastructure/pdf", () => ({ renderMinutesReportPdf }));

import { LiveConsole } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/LiveConsole";

const MIN = 60_000;
const T0 = 1_800_000_000_000;
const NOW = T0 + 5 * MIN;
const FORMAT = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 20,
  substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" as const } },
};
const SQUAD = Array.from({ length: 9 }, (_, index) => ({
  id: `p${index + 1}`,
  name: `Jugador${index + 1}`,
  number: index + 1,
  goalkeeper: index === 0,
  guest: false,
}));
const SLOT_IDS = ["gk", "def-1", "def-2", "def-3", "mid-1", "mid-2", "fwd-1"];
const STARTERS = SQUAD.slice(0, 7).map((player) => player.id);
const lineup = (starters: string[], bench: string[], pair: boolean): RecordedEvent => ({
  id: "lf",
  at: T0,
  type: "lineup-set",
  starters,
  bench,
  ...(pair ? { formationId: "f7-3-2-1", slots: SLOT_IDS.slice(0, starters.length).map((slotId, index) => ({ slotId, playerId: starters[index]! })) } : {}),
  sequence: 1,
});
const FULL = lineup(STARTERS, ["p8", "p9"], true);
const SIX = lineup(STARTERS.slice(0, 6), ["p7", "p8", "p9"], true);
const LEGACY = lineup(STARTERS, ["p8", "p9"], false);
const START: RecordedEvent = { id: "s7", at: T0, type: "period-started", sequence: 2 };
const REPORT_META = { date: "2026-12-13", kickoffAt: null, round: 7, competition: "Liga" };

function fakeServer(initial: RecordedEvent[]) {
  const stored = [...initial];
  recordLiveEventAction.mockImplementation(async (input: { event: MatchEvent }): Promise<LiveActionResult> => {
    if (!stored.some((event) => event.id === input.event.id)) stored.push({ ...input.event, sequence: stored.length + 1 } as RecordedEvent);
    return { ok: true, log: [...stored] };
  });
  return stored;
}

function renderConsole(log: RecordedEvent[], renderedAt = NOW) {
  return render(
    <LiveConsole
      teamId="t1"
      matchId="m1"
      ownName="Benjamín A"
      opponent="Betis"
      isHome
      format={FORMAT}
      roster={SQUAD}
      initialLog={log}
      renderedAt={renderedAt}
      reportMeta={REPORT_META}
    />,
  );
}

const magnet = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name},`) });
const slotOf = (name: string) => magnet(name).closest("li")?.getAttribute("data-slot");
const sent = () => recordLiveEventAction.mock.calls.map((call) => (call[0] as { event: Record<string, unknown> }).event);
const sentTypes = () => sent().map((event) => event.type);
const swapBar = () => screen.queryByRole("group", { name: "Confirmar el intercambio" });
const substitutionBar = () => screen.queryByRole("group", { name: "Confirmar el cambio" });
const formationBar = () => screen.queryByRole("group", { name: "Confirmar el cambio de formación" });

function dragOnto(source: HTMLElement, over: Element) {
  const original = document.elementFromPoint;
  document.elementFromPoint = () => over;
  fireEvent.pointerDown(source, { pointerId: 1, clientX: 0, clientY: 0, button: 0, isPrimary: true });
  fireEvent.pointerMove(source, { pointerId: 1, clientX: 30, clientY: 30 });
  fireEvent.pointerUp(source, { pointerId: 1, clientX: 40, clientY: 40 });
  document.elementFromPoint = original;
}

describe("LiveConsole tactics (step 2.4)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    recordLiveEventAction.mockReset();
    renderMinutesReportPdf.mockReset();
    renderMinutesReportPdf.mockResolvedValue(new Blob(["%PDF-1.3"], { type: "application/pdf" }));
  });
  afterEach(() => vi.useRealTimers());

  describe("swap", () => {
    test("two taps on pitch players open the SwapBar; «Intercambiar» records one positions-swapped (S31)", async () => {
      fakeServer([FULL, START]);
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador2"));
      expect(swapBar()).not.toBeInTheDocument();
      fireEvent.click(magnet("Jugador3"));
      const bar = swapBar();
      expect(bar).toBeInTheDocument();
      expect(substitutionBar()).not.toBeInTheDocument();
      expect(recordLiveEventAction).not.toHaveBeenCalled();

      fireEvent.click(within(bar!).getByRole("button", { name: "Intercambiar" }));
      await waitFor(() => expect(slotOf("Jugador2")).toBe("def-2"));
      expect(slotOf("Jugador3")).toBe("def-1");
      expect(sent()).toEqual([expect.objectContaining({ type: "positions-swapped", firstPlayerId: "p2", secondPlayerId: "p3" })]);
      expect(swapBar()).not.toBeInTheDocument();
      expect(screen.getByText("Intercambio hecho: Jugador2 ↔ Jugador3.")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "En el campo" })).toHaveFocus();
    });

    test("the goalkeeper swaps like anybody else", async () => {
      fakeServer([FULL, START]);
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador1"));
      fireEvent.click(magnet("Jugador5"));
      fireEvent.click(screen.getByRole("button", { name: "Intercambiar" }));
      await waitFor(() => expect(slotOf("Jugador1")).toBe("mid-1"));
      expect(slotOf("Jugador5")).toBe("gk");
    });

    test("dropping a pitch magnet on another swaps them at once, with no bar (S32)", async () => {
      fakeServer([FULL, START]);
      renderConsole([FULL, START]);
      dragOnto(magnet("Jugador2"), magnet("Jugador6"));
      await waitFor(() => expect(slotOf("Jugador2")).toBe("mid-2"));
      expect(slotOf("Jugador6")).toBe("def-1");
      expect(sentTypes()).toEqual(["positions-swapped"]);
      expect(swapBar()).not.toBeInTheDocument();
    });

    test("cancelling the SwapBar records nothing and the focus returns to the first magnet", () => {
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador3"));
      fireEvent.click(within(swapBar()!).getByRole("button", { name: "Cancelar" }));
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      expect(swapBar()).not.toBeInTheDocument();
      expect(magnet("Jugador2")).toHaveFocus();
    });

    test("Escape clears a lifted player and puts the focus back on its magnet", () => {
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador2"));
      expect(magnet("Jugador2")).toHaveAttribute("aria-pressed", "true");
      fireEvent.keyDown(magnet("Jugador2"), { key: "Escape" });
      expect(magnet("Jugador2")).toHaveAttribute("aria-pressed", "false");
      expect(magnet("Jugador2")).toHaveFocus();
    });

    test("a failed swap is pending and Retry resends the very same event (S17)", async () => {
      const stored = fakeServer([FULL, START]);
      recordLiveEventAction.mockResolvedValueOnce({ ok: false, code: "no-disponible", message: "No se ha podido completar la operación.", retryable: true });
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador3"));
      fireEvent.click(screen.getByRole("button", { name: "Intercambiar" }));
      fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
      await waitFor(() => expect(recordLiveEventAction).toHaveBeenCalledTimes(2));
      expect(sent()[1]).toEqual(sent()[0]);
      expect(stored.filter((event) => event.type === "positions-swapped")).toHaveLength(1);
    });

    test("the swap shows in the corrections list and not elsewhere in the live view (#1627-4)", async () => {
      fakeServer([FULL, START]);
      renderConsole([FULL, START]);
      dragOnto(magnet("Jugador2"), magnet("Jugador6"));
      const list = await screen.findByRole("list", { name: "Goles y cambios" });
      expect(within(list).getByText("Intercambio: Jugador2 ↔ Jugador6")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Anular: Intercambio: Jugador2 ↔ Jugador6" })).toBeInTheDocument();
    });
  });

  describe("substitution stays apart (D-44)", () => {
    test("a bench player and a pitch player show the SubstitutionBar, never the SwapBar, and the incomer takes the slot (S33)", async () => {
      fakeServer([FULL, START]);
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador8"));
      expect(substitutionBar()).toHaveTextContent("Sale Jugador2");
      expect(swapBar()).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
      await waitFor(() => expect(slotOf("Jugador8")).toBe("def-1"));
      expect(sentTypes()).toEqual(["substitution"]);
    });

    test("the 1.8 re-pick is gone: after pitch + bench, a second pitch tap makes a swap selection, not a new «sale» (S34)", () => {
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador8"));
      fireEvent.click(magnet("Jugador3"));
      expect(swapBar()).toBeInTheDocument();
      expect(substitutionBar()).not.toBeInTheDocument();
      expect(within(swapBar()!).getByText("Jugador2")).toBeInTheDocument();
      expect(within(swapBar()!).getByText("Jugador3")).toBeInTheDocument();
    });

    test("a bench player lifted cannot take a free slot: no event exists for it", () => {
      fakeServer([SIX, START]);
      renderConsole([SIX, START]);
      fireEvent.click(magnet("Jugador7"));
      fireEvent.click(document.querySelector<HTMLElement>("[data-free-slot]")!);
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      dragOnto(magnet("Jugador7"), document.querySelector("[data-free-slot]")!);
      expect(recordLiveEventAction).not.toHaveBeenCalled();
    });
  });

  describe("free slot", () => {
    test("with a free slot, lifting a pitch player and tapping the slot records player-moved at once (S38)", async () => {
      fakeServer([SIX, START]);
      renderConsole([SIX, START]);
      const free = document.querySelector<HTMLElement>("[data-free-slot]");
      expect(free?.dataset.freeSlot).toBe("fwd-1");
      fireEvent.click(free!);
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(free!);
      await waitFor(() => expect(slotOf("Jugador2")).toBe("fwd-1"));
      expect(sent()).toEqual([expect.objectContaining({ type: "player-moved", playerId: "p2", slotId: "fwd-1" })]);
      expect(screen.getByText("Jugador2 pasa a delantero.")).toBeInTheDocument();
      expect(swapBar()).not.toBeInTheDocument();
    });

    test("dragging a pitch magnet onto the free slot moves it immediately (S38)", async () => {
      fakeServer([SIX, START]);
      renderConsole([SIX, START]);
      dragOnto(magnet("Jugador3"), document.querySelector("[data-free-slot]")!);
      await waitFor(() => expect(slotOf("Jugador3")).toBe("fwd-1"));
      expect(sentTypes()).toEqual(["player-moved"]);
    });

    test("a full pitch offers no destination: only swaps (S39)", () => {
      renderConsole([FULL, START]);
      fireEvent.click(magnet("Jugador2"));
      expect(document.querySelectorAll("[data-free-slot]")).toHaveLength(0);
    });

    test("before kickoff the free slot is not a target either (S40)", () => {
      renderConsole([SIX], T0);
      expect(document.querySelectorAll("[data-free-slot]")).toHaveLength(0);
    });
  });

  describe("formation change", () => {
    const select = () => screen.getByRole("combobox", { name: "Formación" });

    test("the select lists only the formations of the format (S37)", () => {
      renderConsole([FULL, START]);
      const options = within(select()).getAllByRole("option");
      expect(options).toHaveLength(formationsFor(7).length);
      expect(options.every((option) => (option as HTMLOptionElement).value.startsWith("f7-"))).toBe(true);
      expect(select()).toHaveValue("f7-3-2-1");
    });

    test("picking another formation previews the remap and asks to confirm, recording nothing yet (S35)", () => {
      renderConsole([FULL, START]);
      fireEvent.change(select(), { target: { value: "f7-2-3-1" } });
      expect(formationBar()).toHaveTextContent("Cambiar a 2-3-1");
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      expect(slotOf("Jugador1")).toBe("gk");
      expect(select()).toHaveValue("f7-2-3-1");
    });

    test("confirming records one formation-changed with the whole new pair and announces it (S35)", async () => {
      fakeServer([FULL, START]);
      renderConsole([FULL, START]);
      fireEvent.change(select(), { target: { value: "f7-2-3-1" } });
      fireEvent.click(within(formationBar()!).getByRole("button", { name: "Cambiar a 2-3-1" }));
      await waitFor(() => expect(sentTypes()).toEqual(["formation-changed"]));
      const event = sent()[0] as { formationId: string; slots: { slotId: string; playerId: string }[] };
      expect(event.formationId).toBe("f7-2-3-1");
      expect(event.slots).toHaveLength(7);
      expect(event.slots.find((entry) => entry.slotId === "gk")?.playerId).toBe("p1");
      expect(formationBar()).not.toBeInTheDocument();
      expect(screen.getByText("Formación cambiada a 2-3-1.")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "En el campo" })).toHaveFocus();
      expect(select()).toHaveValue("f7-2-3-1");
    });

    test("cancelling records nothing, restores the formation and gives the focus back to the select (S36)", () => {
      renderConsole([FULL, START]);
      fireEvent.change(select(), { target: { value: "f7-2-3-1" } });
      fireEvent.click(within(formationBar()!).getByRole("button", { name: "Cancelar" }));
      expect(recordLiveEventAction).not.toHaveBeenCalled();
      expect(formationBar()).not.toBeInTheDocument();
      expect(select()).toHaveValue("f7-3-2-1");
      expect(select()).toHaveFocus();
    });

    test("going back to the current formation is a no-op: no bar, nothing recorded", () => {
      renderConsole([FULL, START]);
      fireEvent.change(select(), { target: { value: "f7-2-3-1" } });
      fireEvent.change(select(), { target: { value: "f7-3-2-1" } });
      expect(formationBar()).not.toBeInTheDocument();
      expect(recordLiveEventAction).not.toHaveBeenCalled();
    });

    test("while previewing, taps on magnets select nothing", () => {
      renderConsole([FULL, START]);
      fireEvent.change(select(), { target: { value: "f7-2-3-1" } });
      fireEvent.click(magnet("Jugador2"));
      expect(magnet("Jugador2")).toHaveAttribute("aria-pressed", "false");
    });

    test("the formation can be picked between periods but not once the match is over", () => {
      const between: RecordedEvent[] = [FULL, START, { id: "e1", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 }];
      renderConsole(between, T0 + 21 * MIN);
      expect(select()).toBeEnabled();
      cleanup();
      const over: RecordedEvent[] = [...between, { id: "s2", at: T0 + 25 * MIN, type: "period-started", sequence: 4 }, { id: "e2", at: T0 + 45 * MIN, type: "period-ended", sequence: 5 }];
      renderConsole(over, T0 + 46 * MIN);
      expect(select()).toBeDisabled();
    });
  });

  describe("legacy lineup", () => {
    test("the derived layout is only displayed until the first tactical event (S28)", () => {
      renderConsole([LEGACY, START]);
      expect(screen.getByRole("list", { name: "Alineación en el campo" })).toBeInTheDocument();
      expect(slotOf("Jugador1")).toBe("gk");
      expect(recordLiveEventAction).not.toHaveBeenCalled();
    });

    test("the first swap records the derived pair first, at the same instant, then the swap (S29)", async () => {
      fakeServer([LEGACY, START]);
      renderConsole([LEGACY, START]);
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador3"));
      fireEvent.click(screen.getByRole("button", { name: "Intercambiar" }));
      await waitFor(() => expect(sentTypes()).toEqual(["formation-changed", "positions-swapped"]));
      const [materialised, swap] = sent() as [{ formationId: string; slots: unknown[]; at: number }, { at: number }];
      expect(materialised.slots).toHaveLength(7);
      expect(materialised.at).toBe(swap.at);
    });

    test("a formation change on a legacy lineup is the one event (it carries the whole pair itself)", async () => {
      fakeServer([LEGACY, START]);
      renderConsole([LEGACY, START]);
      fireEvent.change(screen.getByRole("combobox", { name: "Formación" }), { target: { value: "f7-2-3-1" } });
      fireEvent.click(screen.getByRole("button", { name: "Cambiar a 2-3-1" }));
      await waitFor(() => expect(sentTypes()).toEqual(["formation-changed"]));
    });
  });

  describe("pitch before kickoff and fallbacks", () => {
    test("magnets show «0'» before kickoff (S41)", () => {
      renderConsole([FULL], T0);
      expect(within(magnet("Jugador2")).getByText("0'")).toBeInTheDocument();
    });

    test("before kickoff there is no formation select and the pitch gestures stay read-only (S40)", () => {
      renderConsole([FULL], T0);
      expect(screen.queryByRole("combobox", { name: "Formación" })).not.toBeInTheDocument();
      fireEvent.click(magnet("Jugador2"));
      fireEvent.click(magnet("Jugador3"));
      expect(swapBar()).not.toBeInTheDocument();
      dragOnto(magnet("Jugador2"), magnet("Jugador3"));
      expect(swapBar()).not.toBeInTheDocument();
      expect(recordLiveEventAction).not.toHaveBeenCalled();
    });

    test("a pre-kickoff bench drag still prepares the substitution and shows the incomer on the pitch once recorded", async () => {
      fakeServer([FULL]);
      renderConsole([FULL], T0);
      dragOnto(magnet("Jugador8"), magnet("Jugador2"));
      expect(substitutionBar()).toHaveTextContent("Entra Jugador8");
      fireEvent.click(screen.getByRole("button", { name: "Cambio" }));
      await waitFor(() => expect(slotOf("Jugador8")).toBe("def-1"));
      expect(magnet("Jugador2")).toHaveAccessibleName(/en el banquillo/);
      expect(screen.queryByRole("region", { name: "Avisos" })).not.toBeInTheDocument();
    });

    test("an on-field player without a slot sends the console back to the plain list", () => {
      const overfull = lineup([...STARTERS, "p8"], ["p9"], true);
      renderConsole([overfull, START]);
      expect(screen.queryByRole("list", { name: "Alineación en el campo" })).not.toBeInTheDocument();
      expect(magnet("Jugador8")).toHaveAccessibleName(/en el campo/);
    });
  });
});
