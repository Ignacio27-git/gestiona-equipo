import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { TakeoverDialog } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/TakeoverDialog";

const holder = { epoch: 2, claimedAt: "2026-12-21T09:00:00Z", syncedAt: "2026-12-21T10:42:00Z" };
const base = { holder, busy: false, refreshed: false, error: null, timeZone: "UTC", onConfirm: vi.fn(), onCancel: vi.fn() };

describe("TakeoverDialog (MRC-4)", () => {
  test("shows the old device's last sync time and warns its unsynced events will be rejected (S40)", () => {
    render(<TakeoverDialog {...base} />);
    const dialog = screen.getByRole("dialog", { name: "Tomar el relevo del partido" });
    expect(dialog).toHaveTextContent("última subida a las 10:42");
    expect(dialog).toHaveTextContent("Lo que ese dispositivo no haya subido se rechazará");
  });

  test("when the old device never pushed it shows the time it reserved the match (S40.1)", () => {
    render(<TakeoverDialog {...base} holder={{ epoch: 2, claimedAt: "2026-12-21T09:00:00Z", syncedAt: null }} />);
    expect(screen.getByRole("dialog")).toHaveTextContent("no ha subido nada desde que reservó el partido a las 09:00");
  });

  test("tells so when the server gave no time at all", () => {
    render(<TakeoverDialog {...base} holder={{ epoch: 2, claimedAt: null, syncedAt: null }} />);
    expect(screen.getByRole("dialog")).toHaveTextContent("No se sabe cuándo subió por última vez");
  });

  test("confirming and cancelling call their handlers", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<TakeoverDialog {...base} onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Sí, tomar el relevo" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("after the epoch moved it says the data changed and asks again (S43.2)", () => {
    render(<TakeoverDialog {...base} refreshed holder={{ epoch: 3, claimedAt: "2026-12-21T11:00:00Z", syncedAt: null }} />);
    expect(screen.getByRole("dialog")).toHaveTextContent("Otro dispositivo ha tomado el partido mientras tanto");
    expect(screen.getByRole("dialog")).toHaveTextContent("a las 11:00");
  });

  test("while sending, the confirm button is disabled so it cannot be sent twice", () => {
    const onConfirm = vi.fn();
    render(<TakeoverDialog {...base} busy onConfirm={onConfirm} />);
    const confirm = screen.getByRole("button", { name: "Tomando el relevo…" });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test("shows a failure as an alert and keeps both buttons", () => {
    render(<TakeoverDialog {...base} error="No se ha podido tomar el relevo. Inténtalo de nuevo." />);
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido tomar el relevo.");
    expect(screen.getByRole("button", { name: "Sí, tomar el relevo" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled();
  });
});
