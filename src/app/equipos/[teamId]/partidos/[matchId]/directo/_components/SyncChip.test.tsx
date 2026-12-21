import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { SyncChip } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SyncChip";
import type { SyncChip as Chip } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/sync-chip";

const props = { teamId: "t1", matchId: "m1", onRetry: vi.fn(), onDiscard: vi.fn() };
const stalled: Chip = { kind: "error", cause: "stalled", eventId: "e3", message: "El servidor no acepta este evento. Reinténtalo o descártalo.", canRetry: true, canDiscard: true };

describe("SyncChip texts (LC9, S66)", () => {
  test("synced says «Sincronizado» with text, not colour only", () => {
    render(<SyncChip {...props} chip={{ kind: "synced" }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Sincronizado");
  });

  test.each([
    [1, "1 evento sin subir"],
    [3, "3 eventos sin subir"],
  ])("pending %i reads «%s»", (pending, text) => {
    render(<SyncChip {...props} chip={{ kind: "pending", pending, sessionExpired: false }} />);
    expect(screen.getByRole("status")).toHaveTextContent(text);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("offline names the pending rows when there are some", () => {
    render(<SyncChip {...props} chip={{ kind: "offline", pending: 2 }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Sin conexión · 2 eventos sin subir");
  });

  test("offline with nothing pending only says there is no connection", () => {
    render(<SyncChip {...props} chip={{ kind: "offline", pending: 0 }} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^Sin conexión$/);
  });

  test("an expired session keeps the rows and links to sign in again, coming back to the console (S9.3)", () => {
    render(<SyncChip {...props} chip={{ kind: "pending", pending: 2, sessionExpired: true }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Tu sesión ha caducado");
    const link = screen.getByRole("link", { name: "Entrar de nuevo" });
    expect(link).toHaveAttribute("href", `/entrar?next=${encodeURIComponent("/equipos/t1/partidos/m1/directo")}`);
  });
});

describe("SyncChip errors", () => {
  test("a rejection stall names the problem and offers «Reintentar» and «Descartar este evento» (S70.2)", () => {
    const onRetry = vi.fn();
    render(<SyncChip {...props} chip={stalled} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Error al subir");
    expect(screen.getByRole("alert")).toHaveTextContent("El servidor no acepta este evento. Reinténtalo o descártalo.");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Descartar este evento" })).toBeInTheDocument();
  });

  test("discarding asks first and deletes only after the coach confirms (S8.3)", () => {
    const onDiscard = vi.fn();
    render(<SyncChip {...props} chip={stalled} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Descartar este evento" }));
    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("no se puede recuperar");
    fireEvent.click(screen.getByRole("button", { name: "Sí, descartar" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  test("cancelling the confirmation goes back to the stall without discarding", () => {
    const onDiscard = vi.fn();
    render(<SyncChip {...props} chip={stalled} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Descartar este evento" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Descartar este evento" })).toBeInTheDocument();
  });

  test("a lost claim is an error with no Reintentar and no Descartar (S45, S9.4)", () => {
    render(<SyncChip {...props} chip={{ kind: "error", cause: "claim-lost", canRetry: false, canDiscard: false }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Error: otro dispositivo lleva el partido");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
