import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ purgePrivateCaches: vi.fn() }));
const local = vi.hoisted(() => ({ planSignInPurge: vi.fn(), purgeMatchesWithoutPending: vi.fn() }));
vi.mock("@/app/_pwa/sw-client", () => client);
vi.mock("@/app/_local-store/pending-events", () => local);

import { PurgeOnMount } from "@/app/_pwa/PurgeOnMount";

beforeEach(() => {
  client.purgePrivateCaches.mockReset().mockResolvedValue(undefined);
  local.planSignInPurge.mockReset().mockResolvedValue({ pending: 0, orphansToDelete: 0 });
  local.purgeMatchesWithoutPending.mockReset().mockResolvedValue(undefined);
});

describe("PurgeOnMount", () => {
  it("purges the personal caches once when it mounts and renders nothing on a clean device", async () => {
    const { container } = render(<PurgeOnMount />);
    await waitFor(() => expect(local.purgeMatchesWithoutPending).toHaveBeenCalled());
    expect(client.purgePrivateCaches).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });

  it("purges the local matches that have no pending row, once (ES-11.1, S26.1, S26.2)", async () => {
    render(<PurgeOnMount />);
    await waitFor(() => expect(local.purgeMatchesWithoutPending).toHaveBeenCalledTimes(1));
    await act(async () => undefined);
    expect(local.purgeMatchesWithoutPending).toHaveBeenCalledTimes(1);
  });

  it("warns how many pending events the device keeps and that they upload on signing in and opening the match (S26.3)", async () => {
    local.planSignInPurge.mockResolvedValue({ pending: 2, orphansToDelete: 0 });
    render(<PurgeOnMount />);
    expect(await screen.findByRole("status")).toHaveTextContent("Este dispositivo guarda 2 eventos sin subir; se subirán al entrar y abrir el partido");
  });

  it("reads in the singular for one pending event", async () => {
    local.planSignInPurge.mockResolvedValue({ pending: 1, orphansToDelete: 0 });
    render(<PurgeOnMount />);
    expect(await screen.findByRole("status")).toHaveTextContent("Este dispositivo guarda 1 evento sin subir; se subirá al entrar y abrir el partido");
  });

  it("states how many unuploaded events are deleted with their matches (S26.6)", async () => {
    local.planSignInPurge.mockResolvedValue({ pending: 0, orphansToDelete: 3 });
    render(<PurgeOnMount />);
    expect(await screen.findByRole("status")).toHaveTextContent("Se eliminan de este dispositivo 3 eventos que no se subieron porque otro dispositivo llevaba el partido");
  });

  it("shows both notices when there are pending rows to keep and orphans to delete (S26.7)", async () => {
    local.planSignInPurge.mockResolvedValue({ pending: 2, orphansToDelete: 1 });
    render(<PurgeOnMount />);
    await screen.findAllByRole("status");
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(screen.getByText(/Se elimina de este dispositivo 1 evento que no se subió/)).toBeInTheDocument();
  });

  it("reads in the singular for one orphan to delete", async () => {
    local.planSignInPurge.mockResolvedValue({ pending: 0, orphansToDelete: 1 });
    render(<PurgeOnMount />);
    expect(await screen.findByRole("status")).toHaveTextContent("Se elimina de este dispositivo 1 evento que no se subió porque otro dispositivo llevaba el partido");
  });

  it("says it before it deletes: the plan is read first and shown, then the purge runs", async () => {
    const seen: string[] = [];
    local.planSignInPurge.mockImplementation(async () => {
      seen.push("plan");
      return { pending: 0, orphansToDelete: 3 };
    });
    local.purgeMatchesWithoutPending.mockImplementation(async () => {
      seen.push(`purge:${screen.queryByRole("status") === null ? "notice-missing" : "notice-shown"}`);
    });
    render(<PurgeOnMount />);
    await waitFor(() => expect(local.purgeMatchesWithoutPending).toHaveBeenCalled());
    expect(seen).toEqual(["plan", "purge:notice-shown"]);
  });
});
