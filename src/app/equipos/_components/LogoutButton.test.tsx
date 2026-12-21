import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const unsent = vi.hoisted(() => ({ readDeviceUnsent: vi.fn() }));
vi.mock("@/app/_local-store/pending-events", () => unsent);

import { LogoutButton } from "@/app/equipos/_components/LogoutButton";

const action = vi.fn(async () => undefined);

beforeEach(() => {
  action.mockClear();
  unsent.readDeviceUnsent.mockReset().mockResolvedValue({ pending: 0, orphans: 0 });
});

describe("LogoutButton (ES-11)", () => {
  it("signs out at once when the device holds nothing unuploaded (S26.2)", async () => {
    render(<LogoutButton action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("warns with the pending count first and signs out only after confirming (S26)", async () => {
    unsent.readDeviceUnsent.mockResolvedValue({ pending: 2, orphans: 0 });
    render(<LogoutButton action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    const warning = await screen.findByRole("alertdialog", { name: "Hay eventos sin subir" });
    expect(warning).toHaveTextContent("Este dispositivo guarda 2 eventos sin subir");
    expect(warning).toHaveTextContent("no se subirán hasta que vuelvas a entrar y abras el partido");
    expect(warning).not.toHaveTextContent("se eliminarán");
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salir de todos modos" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
  });

  it("reads in the singular for one pending event", async () => {
    unsent.readDeviceUnsent.mockResolvedValue({ pending: 1, orphans: 0 });
    render(<LogoutButton action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    const warning = await screen.findByRole("alertdialog");
    expect(warning).toHaveTextContent("Este dispositivo guarda 1 evento sin subir");
    expect(warning).toHaveTextContent("Si sales ahora no se subirá hasta que vuelvas a entrar y abras el partido");
  });

  it("states how many unuploaded events will be deleted when the coach reaches the sign-in page (S26.5)", async () => {
    unsent.readDeviceUnsent.mockResolvedValue({ pending: 0, orphans: 3 });
    render(<LogoutButton action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    const warning = await screen.findByRole("alertdialog");
    expect(warning).toHaveTextContent("se eliminarán 3 eventos que no se subieron porque otro dispositivo llevaba el partido");
    expect(warning).not.toHaveTextContent("guarda");
  });

  it("states both counts when there are both (S26.7)", async () => {
    unsent.readDeviceUnsent.mockResolvedValue({ pending: 2, orphans: 1 });
    render(<LogoutButton action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    const warning = await screen.findByRole("alertdialog");
    expect(warning).toHaveTextContent("Este dispositivo guarda 2 eventos sin subir");
    expect(warning).toHaveTextContent("se eliminará 1 evento que no se subió porque otro dispositivo llevaba el partido");
  });

  it("cancelling keeps the session and changes nothing (S27)", async () => {
    unsent.readDeviceUnsent.mockResolvedValue({ pending: 2, orphans: 1 });
    render(<LogoutButton action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Salir" })).toBeInTheDocument();
  });

  it("asks again after a cancel: the next sign-out reads the counts again", async () => {
    unsent.readDeviceUnsent.mockResolvedValueOnce({ pending: 2, orphans: 0 }).mockResolvedValue({ pending: 0, orphans: 0 });
    render(<LogoutButton action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    expect(unsent.readDeviceUnsent).toHaveBeenCalledTimes(2);
  });
});
