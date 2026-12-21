import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pending = vi.hoisted(() => ({ readMatchPending: vi.fn() }));
vi.mock("@/app/_local-store/pending-events", () => pending);

import { PendingUploadNotice } from "@/app/_pwa/PendingUploadNotice";

beforeEach(() => {
  pending.readMatchPending.mockReset();
});

describe("PendingUploadNotice (ES-12)", () => {
  it("says how many events of this match are waiting to upload on this device (S29)", async () => {
    pending.readMatchPending.mockResolvedValue(3);
    render(<PendingUploadNotice matchId="m1" />);
    const notice = await screen.findByRole("status");
    expect(pending.readMatchPending).toHaveBeenCalledWith("m1");
    expect(notice).toHaveTextContent("Este dispositivo guarda 3 eventos de este partido sin subir");
    expect(notice).toHaveTextContent("lo que ves aquí es lo que ya está en el servidor");
    expect(notice).toHaveTextContent("Se subirán al abrir el partido en directo con conexión.");
  });

  it("reads in the singular for one event", async () => {
    pending.readMatchPending.mockResolvedValue(1);
    render(<PendingUploadNotice matchId="m1" />);
    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent("Este dispositivo guarda 1 evento de este partido sin subir");
    expect(notice).toHaveTextContent("Se subirá al abrir el partido en directo con conexión.");
  });

  it("shows nothing when this match has no pending row, so orphans and other matches never trigger it (S30, S31)", async () => {
    pending.readMatchPending.mockResolvedValue(0);
    const { container } = render(<PendingUploadNotice matchId="m1" />);
    await waitFor(() => expect(pending.readMatchPending).toHaveBeenCalled());
    await act(async () => undefined);
    expect(container).toBeEmptyDOMElement();
  });

  it("looks again when the page becomes visible, so the notice goes once the console synced", async () => {
    pending.readMatchPending.mockResolvedValueOnce(2).mockResolvedValue(0);
    render(<PendingUploadNotice matchId="m1" />);
    await screen.findByRole("status");
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(pending.readMatchPending).toHaveBeenCalledTimes(2);
  });

  it("asks for the match it was given", async () => {
    pending.readMatchPending.mockResolvedValue(0);
    render(<PendingUploadNotice matchId="other" />);
    await waitFor(() => expect(pending.readMatchPending).toHaveBeenCalledWith("other"));
  });
});
