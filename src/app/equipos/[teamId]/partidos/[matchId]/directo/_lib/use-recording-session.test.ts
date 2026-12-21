import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import type { SyncTimers } from "@/application/match/sync-engine";
import type { PushTransportResult, SyncTransport, WireOutcome } from "@/application/match/sync-pending-events";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { MatchEvent, RecordedEvent } from "@/domain/match";

import type { ClaimTransport } from "./claim-transport";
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
const syncTransport: SyncTransport = { push, release: async () => ({ ok: true }) };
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
      overrides: { sync: { transport: syncTransport, timers: noTimers, now: () => 50 }, claims: { transport: claimTransport, timers: noTimers, now: () => 50 } },
    }),
  );
}

beforeEach(() => {
  store = createVolatileLocalEventLog();
  serverLog = [];
  pushAnswer = "ok";
  claimAnswer = { ok: true, response: { status: "granted", epoch: 1 } };
  push.mockClear();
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

describe("useRecordingSession: release (MRC-7, MRC-8)", () => {
  test("a release at the end of an upload cycle shows the reopen state", async () => {
    await store.setClaim(held(1));
    const { result } = setup([LINEUP, { id: "s", at: 1, type: "period-started", sequence: 2 }]);
    await waitFor(() => expect(result.current.canRecord).toBe(true));
    await act(async () => result.current.record({ type: "period-ended" }));
    await waitFor(() => expect(result.current.gate.state).toEqual({ kind: "released" }));
    expect(result.current.canRecord).toBe(false);
  });
});
