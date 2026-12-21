import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import type { SyncTimers } from "@/application/match/sync-engine";
import type { PushTransportResult, SyncTransport, WireOutcome } from "@/application/match/sync-pending-events";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { MatchEvent, MatchId } from "@/domain/match";

import { useEventSync } from "./use-event-sync";

const MATCH = "m1" as MatchId;
const FORMAT = { playersOnField: 2, periods: 1, periodMinutes: 10, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" as const } } };
const tap = (n: number): MatchEvent => ({ id: `e${n}`, at: n * 1_000, type: "clock-paused" });

let store: LocalEventLog;
let stored: string[];
let rejectId: string | null;
let epoch: number;
let timerFns: (() => void)[];
let onLine: boolean;

const timers: SyncTimers = {
  set: (fn) => {
    timerFns.push(fn);
    return timerFns.length;
  },
  clear: () => undefined,
};

const push = vi.fn(async (_matchId: string, events: readonly MatchEvent[], fence: { epoch: number }): Promise<PushTransportResult> => {
  const results: WireOutcome[] = [];
  let halted = false;
  for (const event of events) {
    if (halted) results.push({ eventId: event.id, status: "skipped" });
    else if (fence.epoch !== epoch) {
      halted = true;
      results.push({ eventId: event.id, status: "rejected", reason: "claim-lost" });
    } else if (event.id === rejectId) {
      halted = true;
      results.push({ eventId: event.id, status: "rejected", reason: "invalid", message: "Rechazado." });
    } else {
      stored.push(event.id);
      results.push({ eventId: event.id, status: "stored", sequence: stored.length });
    }
  }
  return { ok: true, results, log: stored.map((id, index) => ({ ...tap(Number(id.slice(1))), sequence: index + 1 })) };
});
const transport: SyncTransport = { push, release: async () => ({ ok: true }) };

function setup(initialStore: LocalEventLog | null = store) {
  const onLogChanged = vi.fn();
  const hook = renderHook(
    ({ log }: { log: LocalEventLog | null }) => useEventSync({ teamId: "t1", matchId: MATCH, format: FORMAT, store: log, transport, now: () => 5, timers, onLogChanged }),
    { initialProps: { log: initialStore } },
  );
  return { ...hook, onLogChanged };
}

beforeEach(async () => {
  store = createVolatileLocalEventLog();
  stored = [];
  rejectId = null;
  epoch = 1;
  timerFns = [];
  onLine = true;
  push.mockClear();
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => onLine);
  await store.setClaim({ matchId: MATCH, deviceId: "d1", epoch: 1, status: "held", claimedAt: 0 });
});

afterEach(() => vi.restoreAllMocks());

describe("useEventSync triggers (ES-5, S10-S14)", () => {
  test("uploads the pending rows on mount and ends synced (S10)", async () => {
    await store.append(MATCH, tap(1));
    await store.append(MATCH, tap(2));
    const { result } = setup();
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "synced" }));
    expect(stored).toEqual(["e1", "e2"]);
    expect(result.current.pending).toBe(0);
  });

  test("makes no request on mount with nothing pending (S14)", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toEqual({ kind: "idle" }));
    expect(push).not.toHaveBeenCalled();
  });

  test("does nothing while the device log is not open yet", async () => {
    await store.append(MATCH, tap(1));
    const { result } = setup(null);
    expect(result.current.chip).toEqual({ kind: "synced" });
    expect(push).not.toHaveBeenCalled();
  });

  test("uploads after a local append without the caller waiting for it (S12)", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toEqual({ kind: "idle" }));
    await store.append(MATCH, tap(1));
    act(() => result.current.notifyRecorded());
    await waitFor(() => expect(stored).toEqual(["e1"]));
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "synced" }));
  });

  test("shows pending(n) right after a local append, before the upload ends (S66)", async () => {
    onLine = false;
    const { result } = setup();
    await store.append(MATCH, tap(1));
    await act(async () => result.current.notifyRecorded());
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "offline", pending: 1 }));
    expect(push).not.toHaveBeenCalled();
  });

  test("uploads when the browser comes back online (S11) and shows offline before", async () => {
    onLine = false;
    await store.append(MATCH, tap(1));
    const { result } = setup();
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "offline", pending: 1 }));
    expect(push).not.toHaveBeenCalled();
    onLine = true;
    act(() => window.dispatchEvent(new Event("online")));
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "synced" }));
    expect(stored).toEqual(["e1"]);
  });

  test("goes offline when the browser says so", async () => {
    await store.append(MATCH, tap(1));
    rejectId = "e1";
    const { result } = setup();
    await waitFor(() => expect(result.current.state.kind).toBe("stalled"));
    onLine = false;
    act(() => window.dispatchEvent(new Event("offline")));
    expect(result.current.online).toBe(false);
  });

  test("uploads when the page becomes visible again (S13)", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toEqual({ kind: "idle" }));
    await store.append(MATCH, tap(1));
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect(stored).toEqual(["e1"]));
  });

  test("stops listening when it unmounts", async () => {
    const { unmount } = setup();
    await waitFor(() => expect(push).not.toHaveBeenCalled());
    await store.append(MATCH, tap(1));
    unmount();
    act(() => window.dispatchEvent(new Event("online")));
    await Promise.resolve();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("useEventSync stall, discard and claim loss", () => {
  test("a rejection stalls with the error chip and ignores automatic triggers (S7, S9.1)", async () => {
    for (const n of [1, 2, 3]) await store.append(MATCH, tap(n));
    rejectId = "e2";
    const { result } = setup();
    await waitFor(() => expect(result.current.chip).toMatchObject({ kind: "error", cause: "stalled", eventId: "e2", message: "Rechazado." }));
    expect(stored).toEqual(["e1"]);
    push.mockClear();
    act(() => window.dispatchEvent(new Event("online")));
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await Promise.resolve();
    expect(push).not.toHaveBeenCalled();
  });

  test("Reintentar sends the head again", async () => {
    await store.append(MATCH, tap(1));
    rejectId = "e1";
    const { result } = setup();
    await waitFor(() => expect(result.current.state.kind).toBe("stalled"));
    rejectId = null;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "synced" }));
    expect(stored).toEqual(["e1"]);
  });

  test("Descartar removes only the stalled head, uploads the rest and refreshes the log (S8.1)", async () => {
    for (const n of [1, 2, 3]) await store.append(MATCH, tap(n));
    rejectId = "e1";
    const { result, onLogChanged } = setup();
    await waitFor(() => expect(result.current.state.kind).toBe("stalled"));
    onLogChanged.mockClear();
    await act(async () => result.current.discard());
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "synced" }));
    expect(stored).toEqual(["e2", "e3"]);
    expect(onLogChanged).toHaveBeenCalled();
  });

  test("a lost claim shows the error chip with no Reintentar and orphans the rows (S45)", async () => {
    await store.append(MATCH, tap(1));
    epoch = 2;
    const { result } = setup();
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "error", cause: "claim-lost", canRetry: false, canDiscard: false }));
    expect(result.current.pending).toBe(0);
    expect(await store.orphanCount(MATCH)).toBe(1);
    act(() => result.current.retry());
    expect(result.current.state).toEqual({ kind: "claim-lost" });
  });

  test("a new claim starts fresh and uploads what was recorded since", async () => {
    await store.append(MATCH, tap(1));
    epoch = 2;
    const { result } = setup();
    await waitFor(() => expect(result.current.state.kind).toBe("claim-lost"));
    await store.setClaim({ matchId: MATCH, deviceId: "d1", epoch: 2, status: "held", claimedAt: 9 });
    await store.append(MATCH, tap(2));
    await act(async () => result.current.claimChanged());
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "synced" }));
    expect(stored).toEqual(["e2"]);
  });
});

describe("useEventSync transient failures", () => {
  test("a failing network backs off, keeps the rows and shows pending, never error (S9)", async () => {
    await store.append(MATCH, tap(1));
    push.mockResolvedValueOnce({ ok: false, reason: "unavailable" });
    const { result } = setup();
    await waitFor(() => expect(result.current.state).toEqual({ kind: "backoff", attempt: 1 }));
    expect(result.current.chip).toEqual({ kind: "pending", pending: 1, sessionExpired: false });
    expect(timerFns).toHaveLength(1);
    act(() => timerFns[0]!());
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "synced" }));
  });

  test("an expired session shows pending with the sign-in flag (S9.3)", async () => {
    await store.append(MATCH, tap(1));
    push.mockResolvedValueOnce({ ok: false, reason: "session-expired" });
    const { result } = setup();
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "pending", pending: 1, sessionExpired: true }));
  });

  test("reports each finished run so the console can refresh its log", async () => {
    await store.append(MATCH, tap(1));
    const { onLogChanged } = setup();
    await waitFor(() => expect(onLogChanged).toHaveBeenCalled());
  });
});
