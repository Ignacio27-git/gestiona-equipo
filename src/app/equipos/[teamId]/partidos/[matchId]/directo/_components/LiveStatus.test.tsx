import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { LiveStatus } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/LiveStatus";

const base = { wakeLock: "active", failure: null, pending: 0, durable: true, onRetry: vi.fn(), onDiscard: vi.fn() } as const;

describe("LiveStatus", () => {
  test("an active wake lock shows a discreet indicator and no hint", () => {
    render(<LiveStatus {...base} />);
    expect(screen.getByText("Pantalla encendida")).toBeInTheDocument();
    expect(screen.queryByText(/apagarse/)).not.toBeInTheDocument();
  });

  test("a released lock says the screen may switch off and what to do (S4.16)", () => {
    render(<LiveStatus {...base} wakeLock="released" />);
    expect(screen.getByText(/La pantalla puede apagarse/)).toBeInTheDocument();
  });

  test("an unsupported browser gets a hint, never an error (S4.15)", () => {
    render(<LiveStatus {...base} wakeLock="unsupported" />);
    expect(screen.getByText(/no puede mantener la pantalla encendida/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("a retryable failure shows the message, how many changes are unsaved and «Reintentar» (S4.18)", () => {
    const onRetry = vi.fn();
    render(<LiveStatus {...base} failure={{ message: "No se ha podido guardar.", retryable: true }} pending={2} onRetry={onRetry} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("No se ha podido guardar.");
    expect(alert).toHaveTextContent("2 cambios sin guardar");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Descartar" })).not.toBeInTheDocument();
  });

  test("one unsaved change reads in the singular", () => {
    render(<LiveStatus {...base} failure={{ message: "x", retryable: true }} pending={1} />);
    expect(screen.getByRole("alert")).toHaveTextContent("1 cambio sin guardar");
  });

  test("a refused event offers «Descartar» instead of a retry that cannot succeed", () => {
    const onDiscard = vi.fn();
    render(<LiveStatus {...base} failure={{ message: "No se puede.", retryable: false }} pending={1} onDiscard={onDiscard} />);
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  test("no failure, no alert", () => {
    render(<LiveStatus {...base} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("a device that cannot save shows a permanent warning with no action to take (PD2)", () => {
    render(<LiveStatus {...base} durable={false} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Este dispositivo no guarda el partido");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("the warning does not replace a failed save: both show", () => {
    render(<LiveStatus {...base} durable={false} failure={{ message: "No se ha podido guardar.", retryable: true }} pending={1} />);
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  test("a device that saves, or one still opening, shows no warning", () => {
    const { rerender } = render(<LiveStatus {...base} durable />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    rerender(<LiveStatus {...base} durable={null} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
