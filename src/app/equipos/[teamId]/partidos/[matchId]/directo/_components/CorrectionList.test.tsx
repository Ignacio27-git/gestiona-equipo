import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { CorrectionList } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/CorrectionList";
import type { CorrectionEntry } from "@/application/match/live-view";

const entry = (over: Partial<CorrectionEntry> & Pick<CorrectionEntry, "eventId" | "type">): CorrectionEntry => ({
  players: [],
  opponentOwnGoal: false,
  formationName: null,
  slotRole: null,
  minute: null,
  voided: false,
  voidTargetId: null,
  ...over,
});

const entries: CorrectionEntry[] = [
  entry({ eventId: "g1", type: "goal-scored", players: [{ role: "scorer", id: "a", name: "Marta" }], minute: { period: 1, minute: 8 } }),
  entry({ eventId: "g2", type: "opponent-goal-scored", minute: { period: 2, minute: 3 } }),
  entry({ eventId: "g3", type: "goal-scored", opponentOwnGoal: true, minute: { period: 2, minute: 9 } }),
  entry({
    eventId: "s1",
    type: "substitution",
    players: [
      { role: "out", id: "a", name: "Marta" },
      { role: "in", id: "b", name: "Lola" },
    ],
  }),
  entry({
    eventId: "s2",
    type: "late-substitution",
    voided: true,
    voidTargetId: "v1",
    players: [
      { role: "out", id: "b", name: "Lola" },
      { role: "in", id: "c", name: "Sara" },
    ],
    minute: { period: 1, minute: 11 },
  }),
];

describe("CorrectionList", () => {
  test("says there is nothing to correct when the list is empty", () => {
    render(<CorrectionList entries={[]} disabled={false} onVoid={vi.fn()} />);
    expect(screen.getByText("Todavía no hay goles ni cambios que corregir.")).toBeInTheDocument();
  });

  test("lists every event in order with a Spanish description and its minute", () => {
    render(<CorrectionList entries={entries} disabled={false} onVoid={vi.fn()} />);
    const items = within(screen.getByRole("list", { name: "Goles y cambios" })).getAllByRole("listitem");
    expect(items.map((item) => item.querySelector("[data-description]")?.textContent)).toEqual([
      "Gol de Marta · Periodo 1, minuto 8",
      "Gol del rival · Periodo 2, minuto 3",
      "Gol en propia puerta del rival · Periodo 2, minuto 9",
      "Cambio: sale Marta, entra Lola",
      "Cambio añadido: sale Lola, entra Sara · Periodo 1, minuto 11",
    ]);
  });

  test("an effective event offers «Anular» for its own id (one void per action)", () => {
    const onVoid = vi.fn();
    render(<CorrectionList entries={entries} disabled={false} onVoid={onVoid} />);
    fireEvent.click(screen.getByRole("button", { name: "Anular: Gol de Marta · Periodo 1, minuto 8" }));
    expect(onVoid).toHaveBeenCalledTimes(1);
    expect(onVoid).toHaveBeenCalledWith("g1");
  });

  test("a voided event stays visible, says so in words and offers «Recuperar» for the void id", () => {
    const onVoid = vi.fn();
    render(<CorrectionList entries={entries} disabled={false} onVoid={onVoid} />);
    const item = screen.getAllByRole("listitem")[4]!;
    expect(item).toHaveTextContent("Anulado");
    fireEvent.click(within(item).getByRole("button", { name: /^Recuperar/ }));
    expect(onVoid).toHaveBeenCalledWith("v1");
    expect(within(item).queryByRole("button", { name: /^Anular/ })).not.toBeInTheDocument();
  });

  test("an effective event is not marked as voided", () => {
    render(<CorrectionList entries={entries.slice(0, 1)} disabled={false} onVoid={vi.fn()} />);
    expect(screen.queryByText("Anulado")).not.toBeInTheDocument();
  });

  test("buttons are inert while disabled", () => {
    const onVoid = vi.fn();
    render(<CorrectionList entries={entries} disabled onVoid={onVoid} />);
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    expect(onVoid).not.toHaveBeenCalled();
  });

  describe("tactical events (step 2.4)", () => {
    const tactical: CorrectionEntry[] = [
      entry({
        eventId: "t1",
        type: "positions-swapped",
        players: [
          { role: "first", id: "a", name: "Marta" },
          { role: "second", id: "b", name: "Lola" },
        ],
      }),
      entry({ eventId: "t2", type: "formation-changed", formationName: "2-3-1" }),
      entry({ eventId: "t3", type: "player-moved", players: [{ role: "moved", id: "a", name: "Marta" }], slotRole: "DEF" }),
      entry({ eventId: "t4", type: "player-moved", players: [{ role: "moved", id: "a", name: "Marta" }], slotRole: null }),
      entry({ eventId: "t5", type: "formation-changed", formationName: null, voided: true, voidTargetId: "v9" }),
    ];

    test("labels the three tactical events in Spanish, with no minute (S10)", () => {
      render(<CorrectionList entries={tactical} disabled={false} onVoid={vi.fn()} />);
      const items = within(screen.getByRole("list", { name: "Goles y cambios" })).getAllByRole("listitem");
      expect(items.map((item) => item.querySelector("[data-description]")?.textContent)).toEqual([
        "Intercambio: Marta ↔ Lola",
        "Formación: 2-3-1",
        "Cambio de puesto: Marta pasa a defensa",
        "Cambio de puesto: Marta",
        "Formación cambiada",
      ]);
    });

    test("each one can be voided and, once voided, restored (S11)", () => {
      const onVoid = vi.fn();
      render(<CorrectionList entries={tactical} disabled={false} onVoid={onVoid} />);
      fireEvent.click(screen.getByRole("button", { name: "Anular: Intercambio: Marta ↔ Lola" }));
      expect(onVoid).toHaveBeenCalledWith("t1");
      fireEvent.click(screen.getByRole("button", { name: "Recuperar: Formación cambiada" }));
      expect(onVoid).toHaveBeenLastCalledWith("v9");
    });
  });
});
