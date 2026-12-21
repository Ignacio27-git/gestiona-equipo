import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import type { SyncTimers } from "@/application/match/sync-engine";
import type { PushTransportResult, SyncTransport, WireOutcome } from "@/application/match/sync-pending-events";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { ReleaseTransportResult } from "@/application/match/release-on-leave";
import type { MatchEvent, RecordedEvent } from "@/domain/match";

import type { ClaimTransport } from "./claim-transport";
import type { LeaveReleaseSender } from "./leave-release-transport";
import { useRecordingSession } from "./use-recording-session";

const local = vi.hoisted(() => ({ open: vi.fn<() => Promise<{ log: LocalEventLog; durable: boolean }>>(), refresh: vi.fn() }));
vi.mock("@/app/_local-store/local-event-log", () => ({ openLocalEventLog: () => local.open() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: local.refresh }) }));

const MATCH = "m1";
const FORMAT = { playersOnField: 2, periods: 1, periodMinutes: 10, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" as const } } };
const LINEUP: RecordedEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: ["b"], sequence: 1 };
const held = (epoch: number) => ({ matchId: MATCH, deviceId: "dev", epoch, status: "held" as const, claimedAt: 1 });

let store: LocalEventLog;
let serverLog: RecordedEvent[];
let claimAnswer: Awaited<ReturnType<ClaimTransport["claim"]>>;
let pushAnswer: "ok" | "claim-lost";

const noTimers: SyncTimers = { set: () => 1, clear: () => undefined };
const push = vi.fn(async (_matchId: string, events: readonly MatchEvent[]): Promise<PushTransportResult> => {
  const results: WireOutcome[] = events.map((event, index) =>
    pushAnswer === "ok" ? { eventId: event.id, status: "stored", sequence: serverLog.length + index + 1 } : { eventId: event.id, status: "rejected", reason: "claim-lost" },
  );
  if (pushAnswer === "ok") for (const [index, event] of events.entries()) serverLog.push({ ...event, sequence: serverLog.length + index + 1 } as RecordedEvent);
  return { ok: true, results, log: [...serverLog] };
});
const syncTransport: SyncTransport = { push };
const leaveSender = vi.fn<LeaveReleaseSender>(async (): Promise<ReleaseTransportResult> => ({ ok: true }));
const claimTransport: ClaimTransport = {
  claim: async () => claimAnswer,
  takeOver: async () => ({ ok: true, epoch: 9 }),
};

function setup(initialLog: readonly RecordedEvent[] = [LINEUP]) {
  serverLog = [...initialLog];
  return renderHook(() =>
    useRecordingSession({
      teamId: "t1",
      matchId: MATCH,
      format: FORMAT,
      initialLog,
      overrides: { sync: { transport: syncTransport, timers: noTimers, now: () => 50 }, leave: { sender: leaveSender }, claims: { transport: claimTransport, timers: noTimers, now: () => 50 } },
    }),
  );
}

beforeEach(() => {
  store = createVolatileLocalEventLog();
  serverLog = [];
  pushAnswer = "ok";
  claimAnswer = { ok: true, response: { status: "granted", epoch: 1 } };
  push.mockClear();
  leaveSender.mockClear();
  local.refresh.mockClear();
  local.open.mockReset().mockImplementation(async () => ({ log: store, durable: true }));
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

describe("useRecordingSession: recording follows the claim (LC10, MRC-8)", () => {
  test("records once the claim is held and uploads the row (S10, S12)", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    await act(async () => result.current.record({ type: "clock-paused" }));
    await waitFor(() => expect(result.current.sync.chip).toEqual({ kind: "synced" }));
    expect(serverLog.map((event) => event.type)).toEqual(["lineup-set", "clock-paused"]);
  });

  test("records nothing and stores nothing while the claim is not held (S53.1)", async () => {
    claimAnswer = { ok: true, response: { status: "held-by-other", epoch: 2, claimedAt: null, syncedAt: null } };
    const { result } = setup();
    await waitFor(() => expect(result.current.gate.state.kind).toBe("held-by-other"));
    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.pending).toBe(0);
    expect(await store.pendingCount(MATCH as never)).toBe(0);
    expect(push).not.toHaveBeenCalled();
  });
});

describe("useRecordingSession: a new claim", () => {
  test("uploads the rows 4.2 left pending under the first claim and asks the page for the server log (S45.4, MRC-9)", async () => {
    await store.append(MATCH as never, { id: "old", at: 5, type: "clock-paused" });
    const { result } = setup();
    await waitFor(() => expect(serverLog.map((event) => event.id)).toEqual(["l", "old"]));
    await waitFor(() => expect(result.current.sync.chip).toEqual({ kind: "synced" }));
    expect(local.refresh).toHaveBeenCalledTimes(1);
  });

  test("a claim the device already held asks nothing of the page", async () => {
    await store.setClaim(held(1));
    const { result } = setup();
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    await act(async () => undefined);
    expect(local.refresh).not.toHaveBeenCalled();
  });
});

describe("useRecordingSession: losing the claim (MRC-5, S45, S48)", () => {
  test("a push answered claim-lost orphans the rows, shows the chip error and the orphans, and turns the gate to held-by-other", async () => {
    await store.setClaim(held(1));
    const { result } = setup();
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    pushAnswer = "claim-lost";
    claimAnswer = { ok: true, response: { status: "held-by-other", epoch: 2, claimedAt: "2026-12-21T10:00:00Z", syncedAt: null } };
    await act(async () => result.current.record({ type: "clock-paused" }));
    await waitFor(() => expect(result.current.chip).toEqual({ kind: "error", cause: "claim-lost", canRetry: false, canDiscard: false }));
    await waitFor(() => expect(result.current.orphans).toHaveLength(1));
    await waitFor(() => expect(result.current.gate.state).toMatchObject({ kind: "held-by-other", holder: { epoch: 2 } }));
    expect(result.current.canRecord).toBe(false);
    expect(result.current.log.map((event) => event.type)).toEqual(["lineup-set"]);
  });

  test("a background check that finds another holder shows the orphans and the chip error without waiting for a push (S48)", async () => {
    await store.setClaim(held(1));
    await store.append(MATCH as never, { id: "p", at: 5, type: "clock-paused" });
    push.mockImplementationOnce(() => new Promise(() => undefined));
    claimAnswer = { ok: true, response: { status: "held-by-other", epoch: 2, claimedAt: null, syncedAt: null } };
    const { result } = setup();
    await waitFor(() => expect(result.current.orphans.map((orphan) => orphan.eventId)).toEqual(["p"]));
    await waitFor(() => expect(result.current.chip).toMatchObject({ kind: "error", cause: "claim-lost" }));
    expect(push).toHaveBeenCalledTimes(1);
  });

  test("a takeover starts a fresh epoch: the orphans stay listed and recording works again (S70, S45.3)", async () => {
    await store.setClaim(held(1));
    await store.append(MATCH as never, { id: "p", at: 5, type: "clock-paused" });
    pushAnswer = "claim-lost";
    claimAnswer = { ok: true, response: { status: "held-by-other", epoch: 2, claimedAt: null, syncedAt: null } };
    const { result } = setup();
    await waitFor(() => expect(result.current.gate.state).toMatchObject({ kind: "held-by-other", holder: { epoch: 2 } }));
    act(() => result.current.gate.openTakeover());
    await act(async () => result.current.gate.confirmTakeover());
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    expect(result.current.orphans).toHaveLength(1);
    pushAnswer = "ok";
    await act(async () => result.current.record({ type: "clock-resumed" }));
    await waitFor(() => expect(serverLog.map((event) => event.type)).toEqual(["lineup-set", "clock-resumed"]));
    expect(local.refresh).toHaveBeenCalled();
  });
});

const ENDED: RecordedEvent[] = [LINEUP, { id: "s", at: 1, type: "period-started", sequence: 2 }, { id: "f", at: 600_000, type: "period-ended", sequence: 3 }];

describe("useRecordingSession: release on leaving (MRC-7, MRC-8, PD-8)", () => {
  test("an upload cycle that ends on an ended match keeps the claim and the controls (S49.3, S53.4, S70.3)", async () => {
    await store.setClaim(held(1));
    const { result } = setup([LINEUP, { id: "s", at: 1, type: "period-started", sequence: 2 }]);
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    await act(async () => result.current.record({ type: "period-ended" }));
    await waitFor(() => expect(result.current.sync.chip).toEqual({ kind: "synced" }));
    expect(result.current.gate.state).toEqual({ kind: "held" });
    expect(result.current.canRecord).toBe(true);
    expect((await store.getClaim(MATCH))?.status).toBe("held");
    expect(leaveSender).not.toHaveBeenCalled();
  });

  test("several corrections in a row upload under the same claim without reopening (S49.2)", async () => {
    await store.setClaim(held(1));
    const { result } = setup(ENDED);
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    for (const type of ["clock-paused", "clock-resumed", "clock-paused"] as const) {
      await act(async () => result.current.record({ type }));
      await waitFor(() => expect(result.current.sync.chip).toEqual({ kind: "synced" }));
      expect(result.current.gate.state).toEqual({ kind: "held" });
    }
    expect(serverLog).toHaveLength(6);
    expect(leaveSender).not.toHaveBeenCalled();
  });

  test("leaving a synced ended match sends the release with the held token (S49)", async () => {
    await store.setClaim(held(4));
    claimAnswer = { ok: true, response: { status: "granted", epoch: 4 } };
    const view = setup(ENDED);
    await waitFor(() => expect(view.result.current.canRecord).toBe(true));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    view.unmount();
    await waitFor(() => expect(leaveSender).toHaveBeenCalledExactlyOnceWith(MATCH, { deviceId: "dev", epoch: 4 }, { unloading: false }));
  });

  test("leaving right after recording a correction does not release before it uploaded (S49.4)", async () => {
    await store.setClaim(held(4));
    claimAnswer = { ok: true, response: { status: "granted", epoch: 4 } };
    const view = setup(ENDED);
    await waitFor(() => expect(view.result.current.canRecord).toBe(true));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    push.mockImplementationOnce(() => new Promise(() => undefined));
    await act(async () => view.result.current.record({ type: "clock-paused" }));
    view.unmount();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(leaveSender).not.toHaveBeenCalled();
  });

  test("a match that has not ended is not released when leaving (S49.7)", async () => {
    await store.setClaim(held(4));
    const view = setup([LINEUP, { id: "s", at: 1, type: "period-started", sequence: 2 }]);
    await waitFor(() => expect(view.result.current.canRecord).toBe(true));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    view.unmount();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(leaveSender).not.toHaveBeenCalled();
  });

  test("reopening after a release that reached the server only: a correction recorded before the claim answer still uploads (PD-8)", async () => {
    await store.setClaim(held(1));
    let answer!: (result: Awaited<ReturnType<ClaimTransport["claim"]>>) => void;
    claimAnswer = undefined as never;
    const slow = new Promise<Awaited<ReturnType<ClaimTransport["claim"]>>>((resolve) => (answer = resolve));
    const view = renderHook(() =>
      useRecordingSession({
        teamId: "t1",
        matchId: MATCH,
        format: FORMAT,
        initialLog: ENDED,
        overrides: {
          sync: { transport: syncTransport, timers: noTimers, now: () => 50 },
          leave: { sender: leaveSender },
          claims: { transport: { claim: () => slow, takeOver: claimTransport.takeOver }, timers: noTimers, now: () => 50 },
        },
      }),
    );
    serverLog = [...ENDED];
    await waitFor(() => expect(view.result.current.canRecord).toBe(true));
    await act(async () => view.result.current.record({ type: "clock-paused" }));
    // The server had released the claim, so the answer is the next epoch: nobody else held the match in between.
    await act(async () => answer({ ok: true, response: { status: "granted", epoch: 2 } }));
    await waitFor(() => expect(serverLog.map((event) => event.type)).toContain("clock-paused"));
    expect(await store.listOrphans(MATCH as never)).toEqual([]);
    expect(await store.getClaim(MATCH)).toMatchObject({ epoch: 2, status: "held" });
  });

  test("the reopen state shows only when the console observes its claim released (S53)", async () => {
    await store.setClaim(held(1));
    const { result } = setup(ENDED);
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    await store.setClaim({ ...held(1), status: "released" });
    await act(async () => result.current.record({ type: "clock-paused" }));
    await waitFor(() => expect(result.current.gate.state).toEqual({ kind: "released" }));
    expect(result.current.canRecord).toBe(false);
  });
});
