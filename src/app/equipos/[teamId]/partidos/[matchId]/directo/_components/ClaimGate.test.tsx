import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { ClaimGate } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/ClaimGate";
import type { ClaimGateState } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-claim-gate";

const handlers = { onRetry: vi.fn(), onReopen: vi.fn(), onTakeOver: vi.fn() };
const view = (state: ClaimGateState, extra: Partial<React.ComponentProps<typeof ClaimGate>> = {}) =>
  render(<ClaimGate state={state} online notice={null} pending={0} {...handlers} {...extra} />);
const holder = { epoch: 2, claimedAt: "2026-12-21T09:00:00Z", syncedAt: null };

describe("ClaimGate", () => {
  test.each<ClaimGateState>([{ kind: "held" }, { kind: "opening" }])("says nothing while the device may record or is still opening (%j)", (state) => {
    const { container } = view(state);
    expect(container).toBeEmptyDOMElement();
  });

  test("announces that the claim is being taken, in a status region", () => {
    view({ kind: "claiming" });
    expect(screen.getByRole("status")).toHaveTextContent("Reservando el partido en este dispositivo…");
  });

  test("read-only offline shows the PD-2 banner and Reintentar (S38)", () => {
    const onRetry = vi.fn();
    view({ kind: "read-only", cause: "offline", message: null }, { online: false, onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent("Conéctate una vez para reservar este partido en este dispositivo");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test("a timeout shows the same banner so the coach can try again (S37.1)", () => {
    view({ kind: "read-only", cause: "timeout", message: null });
    expect(screen.getByRole("alert")).toHaveTextContent("Conéctate una vez para reservar este partido en este dispositivo");
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  test("a refusal shows its own text instead of the offline hint", () => {
    view({ kind: "read-only", cause: "refused", message: "No tienes permiso para hacer esto." });
    expect(screen.getByRole("alert")).toHaveTextContent("No tienes permiso para hacer esto.");
    expect(screen.getByRole("alert")).not.toHaveTextContent("Conéctate una vez");
  });

  test("the retry notice appears under the banner (S38.1)", () => {
    view({ kind: "read-only", cause: "offline", message: null }, { online: false, notice: "Sin conexión: no se puede reservar el partido todavía." });
    expect(screen.getByText("Sin conexión: no se puede reservar el partido todavía.")).toBeInTheDocument();
  });

  test("held by another device explains it and offers the takeover while online (S37, S69)", () => {
    const onTakeOver = vi.fn();
    view({ kind: "held-by-other", holder }, { onTakeOver });
    expect(screen.getByRole("alert")).toHaveTextContent("Otro dispositivo está registrando este partido");
    fireEvent.click(screen.getByRole("button", { name: "Tomar el relevo" }));
    expect(onTakeOver).toHaveBeenCalledTimes(1);
  });

  test("hides «Tomar el relevo» while the takeover dialog is open, keeping the explanation", () => {
    view({ kind: "held-by-other", holder }, { takeoverOpen: true });
    expect(screen.getByRole("alert")).toHaveTextContent("Otro dispositivo está registrando este partido");
    expect(screen.queryByRole("button", { name: "Tomar el relevo" })).not.toBeInTheDocument();
  });

  test("held by another device offline has no takeover entry, only the no-connection note (S43.1)", () => {
    view({ kind: "held-by-other", holder }, { online: false });
    expect(screen.queryByRole("button", { name: "Tomar el relevo" })).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Sin conexión");
  });

  test("a lost claim whose holder is still unknown has no takeover yet", () => {
    view({ kind: "held-by-other", holder: null });
    expect(screen.getByRole("alert")).toHaveTextContent("Otro dispositivo está registrando este partido");
    expect(screen.queryByRole("button", { name: "Tomar el relevo" })).not.toBeInTheDocument();
  });

  test("released shows «Volver a abrir para corregir» (S53)", () => {
    const onReopen = vi.fn();
    view({ kind: "released" }, { onReopen });
    expect(screen.getByRole("status")).toHaveTextContent("El partido ha terminado y todo está subido.");
    fireEvent.click(screen.getByRole("button", { name: "Volver a abrir para corregir" }));
    expect(onReopen).toHaveBeenCalledTimes(1);
  });

  test("released with events still to upload never says everything is uploaded (plural)", () => {
    view({ kind: "released" }, { pending: 3 });
    expect(screen.getByRole("status")).toHaveTextContent("El partido ha terminado. Quedan 3 eventos por subir.");
    expect(screen.getByRole("status")).not.toHaveTextContent("todo está subido");
  });

  test("released with one event still to upload reads in the singular", () => {
    view({ kind: "released" }, { pending: 1 });
    expect(screen.getByRole("status")).toHaveTextContent("El partido ha terminado. Queda 1 evento por subir.");
  });

  test("the reopen notice appears when offline (S53.2)", () => {
    view({ kind: "released" }, { online: false, notice: "Sin conexión: para volver a abrir el partido hace falta conexión." });
    expect(screen.getByText("Sin conexión: para volver a abrir el partido hace falta conexión.")).toBeInTheDocument();
  });
});
