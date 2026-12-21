import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { OrphanedEvents } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/OrphanedEvents";
import type { OrphanRecord } from "@/application/match/local-log";

const orphan = (n: number, event: OrphanRecord["event"]): OrphanRecord => ({ matchId: "m1", eventId: event.id, epoch: 1, event, localSequence: n, orphanedAt: 9_999 });
const names = new Map([["a", "Marta"], ["b", "Nora"]]);
const nameOf = (id: string) => names.get(id) ?? "Jugador";
const at = (hour: number, minute: number) => new Date(2026, 11, 21, hour, minute).getTime();

describe("OrphanedEvents (MRC-5, S45)", () => {
  test("renders nothing without orphans (S14)", () => {
    const { container } = render(<OrphanedEvents orphans={[]} nameOf={nameOf} />);
    expect(container).toBeEmptyDOMElement();
  });

  test("shows the count in the title and the spec notice in the plural", () => {
    render(
      <OrphanedEvents
        orphans={[orphan(1, { id: "e1", at: at(10, 5), type: "goal-scored", scorer: "a" }), orphan(2, { id: "e2", at: at(10, 9), type: "opponent-goal-scored" })]}
        nameOf={nameOf}
      />,
    );
    expect(screen.getByRole("heading", { name: "Eventos no subidos (2)" })).toBeInTheDocument();
    expect(screen.getByText("2 eventos de este dispositivo no se han subido porque otro dispositivo lleva el partido")).toBeInTheDocument();
  });

  test("the notice reads in the singular for one orphan", () => {
    render(<OrphanedEvents orphans={[orphan(1, { id: "e1", at: at(10, 5), type: "clock-paused" })]} nameOf={nameOf} />);
    expect(screen.getByRole("heading", { name: "Eventos no subidos (1)" })).toBeInTheDocument();
    expect(screen.getByText("1 evento de este dispositivo no se ha subido porque otro dispositivo lleva el partido")).toBeInTheDocument();
  });

  test("lists each orphan read-only with what it was and when, in the recorded order", () => {
    render(
      <OrphanedEvents
        orphans={[
          orphan(1, { id: "e1", at: at(10, 5), type: "goal-scored", scorer: "a" }),
          orphan(2, { id: "e2", at: at(10, 9), type: "substitution", outPlayerId: "a", inPlayerId: "b" }),
          orphan(3, { id: "e3", at: at(10, 12), type: "period-ended" }),
        ]}
        nameOf={nameOf}
      />,
    );
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Gol de Marta · 10:05");
    expect(items[1]).toHaveTextContent("Cambio: sale Marta, entra Nora · 10:09");
    expect(items[2]).toHaveTextContent("Final de periodo · 10:12");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
