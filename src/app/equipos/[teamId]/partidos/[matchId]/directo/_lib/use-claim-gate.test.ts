import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import type { SyncTimers } from "@/application/match/sync-engine";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { MatchEvent, MatchId } from "@/domain/match";

import type { ClaimTransport, ClaimTransportResult } from "./claim-transport";
import { useClaimGate } from "./use-claim-gate";

const MATCH = "m1" as MatchId;
const tap = (n: number): MatchEvent => ({ id: `e${n}`, at: n * 1_000, type: "clock-paused" });
const held = (epoch: number) => ({ matchId: MATCH, deviceId: "dev", epoch, status: "held" as const, claimedAt: 1 });

let store: LocalEventLog;
let timerFns: { fn: () => void; ms: number; cleared: boolean }[];
const timers: SyncTimers = {
  set: (fn, ms) => {
    const entry = { fn, ms, cleared: false };
    timerFns.push(entry);
    return entry;
  },
  clear: (handle) => {
    (handle as { cleared: boolean }).cleared = true;
  },
};

const claim = vi.fn<ClaimTransport["claim"]>();
const takeOver = vi.fn<ClaimTransport["takeOver"]>();
const transport: ClaimTransport = { claim, takeOver };

const granted = (epoch: number): ClaimTransportResult => ({ ok: true, response: { status: "granted", epoch } });
const heldByOther = (epoch: number, claimedAt: string | null = "2026-12-21T09:00:00Z", syncedAt: string | null = "2026-12-21T10:42:00Z"): ClaimTransportResult => ({
  ok: true,
  response: { status: "held-by-other", epoch, claimedAt, syncedAt },
});

function setup(online = true, initial: LocalEventLog | null = store) {
  const onChanged = vi.fn();
  const hook = renderHook(
    (props: { online: boolean; log: LocalEventLog | null }) =>
      useClaimGate({ teamId: "t1", matchId: MATCH, store: props.log, online: props.online, transport, now: () => 99, timers, onChanged }),
    { initialProps: { online, log: initial } },
  );
  return { ...hook, onChanged };
}

beforeEach(() => {
  store = createVolatileLocalEventLog();
  timerFns = [];
  claim.mockReset();
  takeOver.mockReset();
});

describe("the claim is read from the device first (LC10, S39)", () => {
  test("is opening while the device log is not open", () => {
    const { result } = setup(true, null);
    expect(result.current.state).toEqual({ kind: "opening" });
    expect(result.current.canRecord).toBe(false);
  });

  test("a claim held on this device records at once offline and never calls the network (S39)", async () => {
    await store.setClaim(held(2));
    const { result } = setup(false);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(result.current.canRecord).toBe(true);
    expect(claim).not.toHaveBeenCalled();
  });

  test("a claim held on this device records at once online while the background check is still waiting (never awaited)", async () => {
    await store.setClaim(held(2));
    claim.mockReturnValue(new Promise(() => undefined));
    const { result } = setup(true);
    await waitFor(() => expect(claim).toHaveBeenCalledTimes(1));
    expect(result.current.state).toEqual({ kind: "held" });
    expect(result.current.canRecord).toBe(true);
  });

  test("the background check at the same epoch changes nothing and notifies nothing", async () => {
    await store.setClaim(held(2));
    claim.mockResolvedValue(granted(2));
    const { result, onChanged } = setup(true);
    await waitFor(() => expect(claim).toHaveBeenCalled());
    await act(async () => undefined);
    expect(result.current.state).toEqual({ kind: "held" });
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe("opening online without a claim (MRC-2)", () => {
  test("claims, stores the token as held and enables recording (S34)", async () => {
    claim.mockResolvedValue(granted(1));
    const { result, onChanged } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(claim).toHaveBeenCalledWith(MATCH, await store.getOrCreateDeviceId());
    expect(await store.getClaim(MATCH)).toMatchObject({ epoch: 1, status: "held", deviceId: await store.getOrCreateDeviceId() });
    expect(onChanged).toHaveBeenCalledWith("claimed");
  });

  test("controls stay disabled while the claim is in flight", async () => {
    claim.mockReturnValue(new Promise(() => undefined));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "claiming" }));
    expect(result.current.canRecord).toBe(false);
  });

  test("held by another device disables recording and keeps the holder's times (S37, S69)", async () => {
    claim.mockResolvedValue(heldByOther(3));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state.kind).toBe("held-by-other"));
    expect(result.current.state).toEqual({ kind: "held-by-other", holder: { epoch: 3, claimedAt: "2026-12-21T09:00:00Z", syncedAt: "2026-12-21T10:42:00Z" } });
    expect(result.current.canRecord).toBe(false);
    expect(await store.getClaim(MATCH)).toBeNull();
  });

  test("a refusal that is not a network problem says why and offers to try again", async () => {
    claim.mockResolvedValue({ ok: false, reason: "refused", message: "No tienes permiso para hacer esto." });
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state.kind).toBe("read-only"));
    expect(result.current.state).toEqual({ kind: "read-only", cause: "refused", message: "No tienes permiso para hacer esto." });
  });

  test("a thrown network error falls to the read-only state", async () => {
    claim.mockRejectedValue(new Error("offline"));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: "read-only", cause: "unavailable" }));
  });

  test("an answer that takes 8 seconds falls to read-only (S37.1) and a late answer is still applied", async () => {
    let answer: (value: ClaimTransportResult) => void = () => undefined;
    claim.mockReturnValue(new Promise<ClaimTransportResult>((resolve) => (answer = resolve)));
    const { result } = setup(true);
    await waitFor(() => expect(timerFns).toHaveLength(1));
    expect(timerFns[0]!.ms).toBe(8_000);
    act(() => timerFns[0]!.fn());
    expect(result.current.state).toMatchObject({ kind: "read-only", cause: "timeout" });
    expect(result.current.canRecord).toBe(false);
    await act(async () => answer(granted(4)));
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
  });

  test("an answer in time clears the 8 second timer", async () => {
    claim.mockResolvedValue(granted(1));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(timerFns.every((entry) => entry.cleared)).toBe(true);
  });
});

describe("offline without a claim: read-only console (PD-2, MRC-3)", () => {
  test("opens read-only and makes no request (S38)", async () => {
    const { result } = setup(false);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "read-only", cause: "offline", message: null }));
    expect(result.current.canRecord).toBe(false);
    expect(claim).not.toHaveBeenCalled();
  });

  test("Reintentar offline only says there is no connection (S38.1)", async () => {
    const { result } = setup(false);
    await waitFor(() => expect(result.current.state.kind).toBe("read-only"));
    act(() => result.current.retry());
    expect(result.current.notice).toBe("Sin conexión: no se puede reservar el partido todavía.");
    expect(result.current.state).toMatchObject({ kind: "read-only", cause: "offline" });
    expect(claim).not.toHaveBeenCalled();
  });

  test("the claim runs by itself when the connection returns (S38.2)", async () => {
    const { result, rerender } = setup(false);
    await waitFor(() => expect(result.current.state.kind).toBe("read-only"));
    claim.mockResolvedValue(granted(1));
    rerender({ online: true, log: store });
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(claim).toHaveBeenCalledTimes(1);
  });

  test("Reintentar online runs the claim (S38.3)", async () => {
    claim.mockResolvedValueOnce({ ok: false, reason: "unavailable", message: "x" });
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state.kind).toBe("read-only"));
    claim.mockResolvedValue(granted(1));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(claim).toHaveBeenCalledTimes(2);
  });

  test("going offline does not touch a console that holds the claim", async () => {
    await store.setClaim(held(1));
    claim.mockResolvedValue(granted(1));
    const { result, rerender } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    rerender({ online: false, log: store });
    expect(result.current.state).toEqual({ kind: "held" });
  });
});

describe("a released match (MRC-8, PD-1)", () => {
  test("opening it online silently claims it again with a new epoch (S53.3)", async () => {
    await store.setClaim({ ...held(2), status: "released" });
    claim.mockResolvedValue(granted(3));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(await store.getClaim(MATCH)).toMatchObject({ epoch: 3, status: "held" });
  });

  test("opening it offline is the read-only state", async () => {
    await store.setClaim({ ...held(2), status: "released" });
    const { result } = setup(false);
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: "read-only", cause: "offline" }));
  });

  test("a release during the session shows the reopen state and nothing claims by itself (S53, S53.1)", async () => {
    await store.setClaim(held(2));
    claim.mockResolvedValue(granted(2));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    claim.mockClear();
    await store.setClaim({ ...held(2), status: "released" });
    await act(async () => result.current.resync());
    expect(result.current.state).toEqual({ kind: "released" });
    expect(result.current.canRecord).toBe(false);
    expect(claim).not.toHaveBeenCalled();
  });

  test("Volver a abrir para corregir claims again with a new epoch and enables recording (S53)", async () => {
    await store.setClaim(held(2));
    claim.mockResolvedValue(granted(2));
    const { result, onChanged } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    await store.setClaim({ ...held(2), status: "released" });
    await act(async () => result.current.resync());
    claim.mockResolvedValue(granted(3));
    act(() => result.current.reopen());
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(await store.getClaim(MATCH)).toMatchObject({ epoch: 3, status: "held" });
    expect(onChanged).toHaveBeenLastCalledWith("claimed");
  });

  test("reopening offline shows the no-connection message and changes nothing (S53.2)", async () => {
    await store.setClaim(held(2));
    const { result, rerender } = setup(false);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    await store.setClaim({ ...held(2), status: "released" });
    await act(async () => result.current.resync());
    rerender({ online: false, log: store });
    act(() => result.current.reopen());
    expect(result.current.notice).toBe("Sin conexión: para volver a abrir el partido hace falta conexión.");
    expect(result.current.state).toEqual({ kind: "released" });
    expect(claim).not.toHaveBeenCalled();
  });

  test("a failed reopen goes back to the reopen state", async () => {
    await store.setClaim(held(2));
    claim.mockResolvedValue(granted(2));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    await store.setClaim({ ...held(2), status: "released" });
    await act(async () => result.current.resync());
    claim.mockResolvedValue({ ok: false, reason: "unavailable", message: "x" });
    act(() => result.current.reopen());
    await waitFor(() => expect(claim).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.state).toEqual({ kind: "released" }));
  });
});

describe("another tab of this device released the claim (PD-8, D1)", () => {
  async function heldThenReleasedElsewhere() {
    await store.setClaim(held(2));
    const rendered = setup(false);
    await waitFor(() => expect(rendered.result.current.state).toEqual({ kind: "held" }));
    await store.setClaim({ ...held(2), status: "released" });
    return rendered;
  }
  const setVisibility = (state: DocumentVisibilityState) => Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });

  test("coming back to the window re-reads the device's claim and shows the reopen state, with no network call", async () => {
    const { result } = await heldThenReleasedElsewhere();
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(result.current.state).toEqual({ kind: "released" }));
    expect(result.current.canRecord).toBe(false);
    expect(claim).not.toHaveBeenCalled();
  });

  test("the tab becoming visible re-reads the device's claim", async () => {
    const { result } = await heldThenReleasedElsewhere();
    setVisibility("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(result.current.state).toEqual({ kind: "released" }));
  });

  test("the tab becoming hidden reads nothing", async () => {
    const { result } = await heldThenReleasedElsewhere();
    setVisibility("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await act(async () => undefined);
    expect(result.current.state).toEqual({ kind: "held" });
    setVisibility("visible");
  });

  test("stops listening once unmounted", async () => {
    const { unmount } = await heldThenReleasedElsewhere();
    const removed = vi.spyOn(window, "removeEventListener");
    unmount();
    expect(removed).toHaveBeenCalledWith("focus", expect.any(Function));
    removed.mockRestore();
  });
});

describe("losing the claim (MRC-5, MRC-6)", () => {
  test("a background check answering held-by-other orphans the rows, disables recording and tells the console (S48)", async () => {
    await store.setClaim(held(1));
    await store.append(MATCH, tap(1));
    claim.mockResolvedValue(heldByOther(2));
    const { result, onChanged } = setup(true);
    await waitFor(() => expect(result.current.state.kind).toBe("held-by-other"));
    expect(result.current.canRecord).toBe(false);
    expect(await store.pendingCount(MATCH)).toBe(0);
    expect(await store.orphanCount(MATCH)).toBe(1);
    expect(await store.getClaim(MATCH)).toMatchObject({ status: "lost" });
    expect(onChanged).toHaveBeenCalledWith("lost");
  });

  test("a background check granting a different epoch orphans the old rows and moves on to the new claim (S45.2)", async () => {
    await store.setClaim(held(1));
    await store.append(MATCH, tap(1));
    claim.mockResolvedValue(granted(3));
    const { result, onChanged } = setup(true);
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith("claimed"));
    expect(result.current.state).toEqual({ kind: "held" });
    expect(await store.orphanCount(MATCH)).toBe(1);
    expect(await store.pendingCount(MATCH)).toBe(0);
  });

  test("a push that found the claim lost (local claim lost) moves the gate to held-by-other and asks who holds it", async () => {
    await store.setClaim(held(1));
    claim.mockResolvedValue(granted(1));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    await store.setClaim({ ...held(1), status: "lost" });
    claim.mockResolvedValue(heldByOther(2));
    await act(async () => result.current.resync());
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: "held-by-other", holder: { epoch: 2 } }));
  });

  test("a lost claim seen offline keeps recording off and offers no holder yet", async () => {
    await store.setClaim({ ...held(1), status: "lost" });
    const { result } = setup(false);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held-by-other", holder: null }));
    expect(claim).not.toHaveBeenCalled();
  });

  test("a lost claim opened online reads the holder", async () => {
    await store.setClaim({ ...held(1), status: "lost" });
    claim.mockResolvedValue(heldByOther(2));
    const { result } = setup(true);
    await waitFor(() => expect(result.current.state).toMatchObject({ kind: "held-by-other", holder: { epoch: 2 } }));
  });

  test("the holder released meanwhile: the claim is granted again at a new epoch and the old orphans stay (S45.2)", async () => {
    await store.setClaim({ ...held(1), status: "lost" });
    claim.mockResolvedValue(granted(3));
    const { result, onChanged } = setup(true);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    expect(await store.getClaim(MATCH)).toMatchObject({ epoch: 3, status: "held" });
    expect(onChanged).toHaveBeenCalledWith("claimed");
  });
});

describe("recheck after the page came back from the back-forward cache (PD-8)", () => {
  test("asks the server again; a release sent on pagehide shows as a new claim at the next epoch", async () => {
    await store.setClaim(held(2));
    claim.mockResolvedValue(granted(2));
    const { result, onChanged } = setup(true);
    await waitFor(() => expect(claim).toHaveBeenCalledTimes(1));
    claim.mockResolvedValue(granted(3));
    act(() => result.current.recheck());
    await waitFor(() => expect(claim).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith("claimed"));
    expect(result.current.state).toEqual({ kind: "held" });
    expect(await store.getClaim(MATCH)).toMatchObject({ epoch: 3, status: "held" });
  });

  test("offline it asks nothing", async () => {
    await store.setClaim(held(2));
    const { result } = setup(false);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held" }));
    act(() => result.current.recheck());
    expect(claim).not.toHaveBeenCalled();
  });
});

describe("takeover with confirmation (MRC-4)", () => {
  async function heldElsewhere() {
    claim.mockResolvedValue(heldByOther(3));
    const rendered = setup(true);
    await waitFor(() => expect(rendered.result.current.state.kind).toBe("held-by-other"));
    return rendered;
  }

  test("opening the dialog shows the holder and changes nothing (S40)", async () => {
    const { result } = await heldElsewhere();
    act(() => result.current.openTakeover());
    expect(result.current.takeover).toEqual({
      holder: { epoch: 3, claimedAt: "2026-12-21T09:00:00Z", syncedAt: "2026-12-21T10:42:00Z" },
      busy: false,
      refreshed: false,
      error: null,
    });
    expect(takeOver).not.toHaveBeenCalled();
  });

  test("confirming sends the epoch the coach saw, stores the new claim and enables recording (S41, S70)", async () => {
    const { result, onChanged } = await heldElsewhere();
    act(() => result.current.openTakeover());
    takeOver.mockResolvedValue({ ok: true, epoch: 4 });
    await act(async () => result.current.confirmTakeover());
    expect(takeOver).toHaveBeenCalledWith(MATCH, await store.getOrCreateDeviceId(), 3);
    expect(result.current.state).toEqual({ kind: "held" });
    expect(result.current.takeover).toBeNull();
    expect(await store.getClaim(MATCH)).toMatchObject({ epoch: 4, status: "held", deviceId: await store.getOrCreateDeviceId() });
    expect(onChanged).toHaveBeenLastCalledWith("claimed");
  });

  test("cancelling changes nothing (S42)", async () => {
    const { result } = await heldElsewhere();
    act(() => result.current.openTakeover());
    act(() => result.current.cancelTakeover());
    expect(result.current.takeover).toBeNull();
    expect(result.current.state.kind).toBe("held-by-other");
    expect(takeOver).not.toHaveBeenCalled();
    expect(await store.getClaim(MATCH)).toBeNull();
  });

  test("an epoch that moved re-reads the claim and asks again with the new holder (S43.2)", async () => {
    const { result } = await heldElsewhere();
    act(() => result.current.openTakeover());
    takeOver.mockResolvedValue({ ok: false, reason: "epoch-moved", message: "x" });
    claim.mockResolvedValue(heldByOther(4, "2026-12-21T11:00:00Z", null));
    await act(async () => result.current.confirmTakeover());
    expect(result.current.takeover).toEqual({ holder: { epoch: 4, claimedAt: "2026-12-21T11:00:00Z", syncedAt: null }, busy: false, refreshed: true, error: null });
    expect(result.current.state).toMatchObject({ kind: "held-by-other", holder: { epoch: 4 } });
    expect(takeOver).toHaveBeenCalledTimes(1);
  });

  test("an epoch that moved and a holder that let go means the claim is simply granted", async () => {
    const { result } = await heldElsewhere();
    act(() => result.current.openTakeover());
    takeOver.mockResolvedValue({ ok: false, reason: "epoch-moved", message: "x" });
    claim.mockResolvedValue(granted(5));
    await act(async () => result.current.confirmTakeover());
    expect(result.current.state).toEqual({ kind: "held" });
    expect(result.current.takeover).toBeNull();
  });

  test("a network failure keeps the dialog open with a message", async () => {
    const { result } = await heldElsewhere();
    act(() => result.current.openTakeover());
    takeOver.mockRejectedValue(new Error("offline"));
    await act(async () => result.current.confirmTakeover());
    expect(result.current.takeover).toMatchObject({ busy: false, error: "No se ha podido tomar el relevo. Inténtalo de nuevo." });
    expect(result.current.state.kind).toBe("held-by-other");
  });

  test("offline there is no takeover: a no-connection message and nothing changes (S43.1)", async () => {
    const { result, rerender } = await heldElsewhere();
    rerender({ online: false, log: store });
    act(() => result.current.openTakeover());
    expect(result.current.takeover).toBeNull();
    expect(result.current.notice).toBe("Sin conexión: para tomar el relevo hace falta conexión.");
    expect(takeOver).not.toHaveBeenCalled();
  });

  test("without the holder's epoch (claim lost offline) the dialog first reads it", async () => {
    await store.setClaim({ ...held(1), status: "lost" });
    const { result, rerender } = setup(false);
    await waitFor(() => expect(result.current.state).toEqual({ kind: "held-by-other", holder: null }));
    claim.mockResolvedValue(heldByOther(2));
    rerender({ online: true, log: store });
    await waitFor(() => expect(result.current.state).toMatchObject({ holder: { epoch: 2 } }));
    act(() => result.current.openTakeover());
    expect(result.current.takeover).toMatchObject({ holder: { epoch: 2 } });
  });
});
