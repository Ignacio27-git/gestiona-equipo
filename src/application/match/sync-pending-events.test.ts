import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MatchEvent, MatchId, RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import type { LocalEventLog } from "./local-log";
import { createVolatileLocalEventLog } from "./volatile-local-log";
import type { PermanentReason } from "./push-events";
import type { RecordingFence } from "./recording-claim";
import {
  MAX_SYNC_BATCH,
  syncPendingEvents,
  type PushTransportResult,
  type ReleaseTransportResult,
  type SyncTransport,
  type WireOutcome,
} from "./sync-pending-events";

const MATCH = "match-1" as MatchId;
const DEVICE = "device-1";
const NOW = 50_000;
const SHORT: MatchFormat = {
  playersOnField: 2,
  periods: 1,
  periodMinutes: 10,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const tap = (n: number): MatchEvent => ({ id: `e${n}`, at: n * 1_000, type: "clock-paused" });
const served = (n: number, sequence: number): RecordedEvent => ({ ...tap(n), sequence });
const MIN = 60_000;
const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a", "b"], bench: [] };
const kickoff: MatchEvent = { id: "k", at: 0, type: "period-started" };
const final: MatchEvent = { id: "f", at: 10 * MIN, type: "period-ended" };

/**
 * A small server: it stores events in the order they arrive while the fence matches its epoch, answers a replay
 * with `already-present`, rejects the ids in `reject` and skips everything after the first failure, exactly like
 * the batch use case.
 */
function fakeServer(options: { epoch?: number; initial?: RecordedEvent[]; reject?: Record<string, PermanentReason> } = {}) {
  const state = { epoch: options.epoch ?? 1, log: [...(options.initial ?? [])], reject: options.reject ?? {}, released: false };
  const push = vi.fn(async (_matchId: string, events: readonly MatchEvent[], fence: RecordingFence): Promise<PushTransportResult> => {
    const results: WireOutcome[] = [];
    let halted = false;
    for (const event of events) {
      if (halted) {
        results.push({ eventId: event.id, status: "skipped" });
        continue;
      }
      if (fence.epoch !== state.epoch) {
        results.push({ eventId: event.id, status: "rejected", reason: "claim-lost" });
        halted = true;
        continue;
      }
      const present = state.log.find((row) => row.id === event.id);
      if (present) {
        results.push({ eventId: event.id, status: "already-present", sequence: present.sequence });
        continue;
      }
      const reason = state.reject[event.id];
      if (reason) {
        results.push({ eventId: event.id, status: "rejected", reason, message: `refused ${event.id}` });
        halted = true;
        continue;
      }
      const sequence = state.log.length + 1;
      state.log.push({ ...event, sequence });
      results.push({ eventId: event.id, status: "stored", sequence });
    }
    return { ok: true, results, log: [...state.log] };
  });
  const release = vi.fn(async (): Promise<ReleaseTransportResult> => {
    state.released = true;
    return { ok: true };
  });
  return { state, push, release, transport: { push, release } satisfies SyncTransport };
}

let log: LocalEventLog;

async function hold(epoch = 1) {
  await log.setClaim({ matchId: MATCH, deviceId: DEVICE, epoch, status: "held", claimedAt: 1 });
}

async function record(...events: MatchEvent[]) {
  for (const event of events) await log.append(MATCH, event);
}

const sync = (transport: SyncTransport, options?: { releaseOwed?: boolean }) =>
  syncPendingEvents({ log, transport, now: () => NOW, format: SHORT }, MATCH, options);

beforeEach(() => {
  log = createVolatileLocalEventLog();
});

describe("syncPendingEvents: batches and order (S1, S1.1, S6)", () => {
  it("sends the pending events in order with the claim token, then marks them synced", async () => {
    await hold(3);
    await record(tap(1), tap(2), tap(3));
    const server = fakeServer({ epoch: 3 });
    const result = await sync(server.transport);
    expect(server.push).toHaveBeenCalledTimes(1);
    expect(server.push).toHaveBeenCalledWith(MATCH, [tap(1), tap(2), tap(3)], { deviceId: DEVICE, epoch: 3 });
    expect(result).toEqual({ kind: "synced", pushed: 3, released: false });
    expect(await log.pendingCount(MATCH)).toBe(0);
    expect((await log.list(MATCH)).map((event) => [event.id, event.sequence])).toEqual([
      ["e1", 1],
      ["e2", 2],
      ["e3", 3],
    ]);
  });

  it("splits 120 pending events into batches of at most 50, in order", async () => {
    await hold();
    await record(...Array.from({ length: 120 }, (_, i) => tap(i + 1)));
    const server = fakeServer();
    const result = await sync(server.transport);
    expect(MAX_SYNC_BATCH).toBe(50);
    expect(server.push.mock.calls.map(([, events]) => events.length)).toEqual([50, 50, 20]);
    expect(server.state.log.map((event) => event.id)).toEqual(Array.from({ length: 120 }, (_, i) => `e${i + 1}`));
    expect(result).toEqual({ kind: "synced", pushed: 120, released: false });
    expect(await log.pendingCount(MATCH)).toBe(0);
  });
});

describe("syncPendingEvents: sequence rewrite and adoption (S17-S20)", () => {
  it("rewrites the local sequences to the server's and adopts the events it never saw", async () => {
    await hold();
    await record(tap(1), tap(2));
    const server = fakeServer({ initial: [served(11, 1), served(12, 2)] });
    await sync(server.transport);
    expect((await log.list(MATCH)).map((event) => [event.id, event.sequence])).toEqual([
      ["e11", 1],
      ["e12", 2],
      ["e1", 3],
      ["e2", 4],
    ]);
    expect(await log.isFullySynced(MATCH)).toBe(true);
  });

  it("keeps a stalled queue pending while still adopting what the server holds (S20)", async () => {
    await hold();
    await record(tap(1), tap(2), tap(3));
    const server = fakeServer({ initial: [served(11, 1)], reject: { e2: "invalid" } });
    await sync(server.transport);
    expect((await log.list(MATCH)).map((event) => [event.id, event.sequence])).toEqual([
      ["e11", 1],
      ["e1", 2],
      ["e2", 3],
      ["e3", 4],
    ]);
    expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e2", "e3"]);
  });
});

describe("syncPendingEvents: permanent rejection stalls (S7, S8)", () => {
  it("syncs the events before the rejected one, keeps it and the later ones pending, and names it", async () => {
    await hold();
    await record(tap(1), tap(2), tap(3), tap(4));
    const server = fakeServer({ reject: { e3: "event-not-allowed" } });
    const result = await sync(server.transport);
    expect(result).toEqual({ kind: "stalled", eventId: "e3", reason: "event-not-allowed", message: "refused e3" });
    expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e3", "e4"]);
    expect(server.state.log.map((event) => event.id)).toEqual(["e1", "e2"]);
    expect(server.push).toHaveBeenCalledTimes(1);
  });

  it("stalls on the first event when it is the rejected one and loses nothing", async () => {
    await hold();
    await record(tap(1), tap(2));
    const server = fakeServer({ reject: { e1: "invalid" } });
    const result = await sync(server.transport);
    expect(result).toMatchObject({ kind: "stalled", eventId: "e1", reason: "invalid" });
    expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e1", "e2"]);
    expect(await log.orphanCount()).toBe(0);
  });

  it("stays a stall on the next run until the head changes, sending the same head again", async () => {
    await hold();
    await record(tap(1), tap(2));
    const server = fakeServer({ reject: { e1: "invalid" } });
    await sync(server.transport);
    await sync(server.transport);
    expect(server.push.mock.calls[1]?.[1].map((event) => event.id)).toEqual(["e1", "e2"]);
  });
});

describe("syncPendingEvents: transient failures never stall (S9, S9.3)", () => {
  it("keeps every row pending when the call fails and says why", async () => {
    await hold();
    await record(tap(1), tap(2));
    const result = await sync({ push: async () => ({ ok: false, reason: "unavailable" }), release: vi.fn() });
    expect(result).toEqual({ kind: "transient", reason: "unavailable", releaseOwed: false });
    expect(await log.pendingCount(MATCH)).toBe(2);
  });

  it("treats a thrown call like a network failure", async () => {
    await hold();
    await record(tap(1));
    const result = await sync({
      push: async () => {
        throw new Error("offline");
      },
      release: vi.fn(),
    });
    expect(result).toEqual({ kind: "transient", reason: "unavailable", releaseOwed: false });
    expect(await log.pendingCount(MATCH)).toBe(1);
  });

  it("marks what was stored before a transient outcome and leaves the rest pending", async () => {
    await hold();
    await record(tap(1), tap(2), tap(3));
    const result = await sync({
      push: async () => ({
        ok: true,
        results: [
          { eventId: "e1", status: "stored", sequence: 1 },
          { eventId: "e2", status: "transient", reason: "unavailable" },
          { eventId: "e3", status: "skipped" },
        ],
        log: [served(1, 1)],
      }),
      release: vi.fn(),
    });
    expect(result).toEqual({ kind: "transient", reason: "unavailable", releaseOwed: false });
    expect((await log.pendingRecords(MATCH)).map((event) => [event.id, event.sequence])).toEqual([
      ["e2", 2],
      ["e3", 3],
    ]);
  });

  it("reports an expired session and keeps the rows untouched (S9.3)", async () => {
    await hold();
    await record(tap(1), tap(2));
    const result = await sync({
      push: async () => ({
        ok: true,
        results: [
          { eventId: "e1", status: "transient", reason: "session-expired" },
          { eventId: "e2", status: "transient", reason: "session-expired" },
        ],
        log: null,
      }),
      release: vi.fn(),
    });
    expect(result).toEqual({ kind: "transient", reason: "session-expired", releaseOwed: false });
    expect(await log.pendingCount(MATCH)).toBe(2);
    expect(await log.orphanCount()).toBe(0);
  });

  it("treats a response that confirms nothing and fails nothing as transient instead of looping", async () => {
    await hold();
    await record(tap(1));
    const push = vi.fn(async (): Promise<PushTransportResult> => ({ ok: true, results: [], log: null }));
    const result = await sync({ push, release: vi.fn() });
    expect(result).toEqual({ kind: "transient", reason: "unavailable", releaseOwed: false });
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("treats a sequence collision as transient and writes nothing", async () => {
    await hold();
    await log.adopt(MATCH, () => [served(11, 1)]);
    await record(tap(1));
    const before = await log.list(MATCH);
    const result = await sync({
      push: async () => ({ ok: true, results: [{ eventId: "e1", status: "stored", sequence: 1 }], log: null }),
      release: vi.fn(),
    });
    expect(result).toEqual({ kind: "transient", reason: "unavailable", releaseOwed: false });
    expect(await log.list(MATCH)).toEqual(before);
    expect(await log.pendingCount(MATCH)).toBe(1);
  });
});

describe("syncPendingEvents: claim lost (S44, S45, S48)", () => {
  it("orphans the pending rows, marks the claim lost and reports it", async () => {
    await hold(1);
    await record(tap(1), tap(2));
    const server = fakeServer({ epoch: 2, initial: [served(21, 1)] });
    const result = await sync(server.transport);
    expect(result).toEqual({ kind: "claim-lost", orphaned: true });
    expect(await log.pendingCount(MATCH)).toBe(0);
    expect((await log.listOrphans(MATCH)).map((orphan) => [orphan.eventId, orphan.epoch])).toEqual([
      ["e1", 1],
      ["e2", 1],
    ]);
    expect((await log.getClaim(MATCH))?.status).toBe("lost");
    expect(server.state.log).toHaveLength(1);
  });

  it("marks the rows stored before a mid-batch takeover synced and orphans only the rest", async () => {
    await hold(1);
    await record(tap(1), tap(2), tap(3));
    const result = await sync({
      push: async () => ({
        ok: true,
        results: [
          { eventId: "e1", status: "stored", sequence: 1 },
          { eventId: "e2", status: "rejected", reason: "claim-lost" },
          { eventId: "e3", status: "rejected", reason: "claim-lost" },
        ],
        log: [served(1, 1)],
      }),
      release: vi.fn(),
    });
    expect(result).toEqual({ kind: "claim-lost", orphaned: true });
    expect((await log.list(MATCH)).map((event) => event.id)).toEqual(["e1"]);
    expect((await log.listOrphans(MATCH)).map((orphan) => orphan.eventId)).toEqual(["e2", "e3"]);
  });

  it("does not upload again once the claim is lost: no request, still claim-lost", async () => {
    await hold(1);
    await record(tap(1));
    const server = fakeServer({ epoch: 2 });
    await sync(server.transport);
    server.push.mockClear();
    await record(tap(2));
    expect(await sync(server.transport)).toEqual({ kind: "claim-lost", orphaned: false });
    expect(server.push).not.toHaveBeenCalled();
    expect(await log.pendingCount(MATCH)).toBe(1);
  });
});

describe("syncPendingEvents: nothing to do (S14, MRC-9)", () => {
  it("makes no request when nothing is pending, even with orphans stored", async () => {
    await hold(1);
    await record(tap(1));
    await log.orphanPending(MATCH, 1, 10);
    const server = fakeServer();
    expect(await sync(server.transport)).toEqual({ kind: "idle" });
    expect(server.push).not.toHaveBeenCalled();
  });

  it("makes no request without a held claim and keeps legacy rows pending, never orphaned (S45.4)", async () => {
    await record(tap(1), tap(2));
    const server = fakeServer();
    expect(await sync(server.transport)).toEqual({ kind: "no-claim" });
    expect(server.push).not.toHaveBeenCalled();
    expect(await log.pendingCount(MATCH)).toBe(2);
    expect(await log.orphanCount()).toBe(0);
  });

  it("makes no request after the claim was released (S52)", async () => {
    await log.setClaim({ matchId: MATCH, deviceId: DEVICE, epoch: 1, status: "released", claimedAt: 1 });
    await record(tap(1));
    const server = fakeServer();
    expect(await sync(server.transport)).toEqual({ kind: "no-claim" });
    expect(server.push).not.toHaveBeenCalled();
  });
});

describe("syncPendingEvents: release (S49, S51, S51.1)", () => {
  it("releases the claim once the last pending event of an ended match is synced", async () => {
    await hold(2);
    await record(lineup, kickoff, final);
    const server = fakeServer({ epoch: 2 });
    const result = await sync(server.transport);
    expect(server.release).toHaveBeenCalledWith(MATCH, { deviceId: DEVICE, epoch: 2 });
    expect(result).toEqual({ kind: "synced", pushed: 3, released: true });
    expect(await log.getClaim(MATCH)).toEqual({ matchId: MATCH, deviceId: DEVICE, epoch: 2, status: "released", claimedAt: 1 });
  });

  it("does not release a match that is not over (S51.1)", async () => {
    await hold(2);
    await record(lineup, kickoff);
    const server = fakeServer({ epoch: 2 });
    const result = await sync(server.transport);
    expect(server.release).not.toHaveBeenCalled();
    expect(result).toEqual({ kind: "synced", pushed: 2, released: false });
    expect((await log.getClaim(MATCH))?.status).toBe("held");
  });

  it("does not release while a row is still pending (S51)", async () => {
    await hold(2);
    await record(lineup, kickoff, final);
    const server = fakeServer({ epoch: 2, reject: { f: "invalid" } });
    const result = await sync(server.transport);
    expect(result).toMatchObject({ kind: "stalled", eventId: "f" });
    expect(server.release).not.toHaveBeenCalled();
    expect((await log.getClaim(MATCH))?.status).toBe("held");
  });

  it("does not release when this run uploaded nothing, so a reopened match stays claimed (PD-1)", async () => {
    await hold(2);
    await log.adopt(MATCH, () => [{ ...lineup, sequence: 1 }, { ...kickoff, sequence: 2 }, { ...final, sequence: 3 }]);
    const server = fakeServer({ epoch: 2 });
    expect(await sync(server.transport)).toEqual({ kind: "idle" });
    expect(server.release).not.toHaveBeenCalled();
  });

  it("releases an owed release without pushing anything when told it is owed", async () => {
    await hold(2);
    await log.adopt(MATCH, () => [{ ...lineup, sequence: 1 }, { ...kickoff, sequence: 2 }, { ...final, sequence: 3 }]);
    const server = fakeServer({ epoch: 2 });
    const result = await sync(server.transport, { releaseOwed: true });
    expect(server.push).not.toHaveBeenCalled();
    expect(result).toEqual({ kind: "synced", pushed: 0, released: true });
    expect((await log.getClaim(MATCH))?.status).toBe("released");
  });

  it("keeps the release owed when the release call fails transiently", async () => {
    await hold(2);
    await record(lineup, kickoff, final);
    const server = fakeServer({ epoch: 2 });
    const result = await sync({ push: server.push, release: async () => ({ ok: false, reason: "unavailable" }) });
    expect(result).toEqual({ kind: "transient", reason: "unavailable", releaseOwed: true });
    expect(await log.pendingCount(MATCH)).toBe(0);
    expect((await log.getClaim(MATCH))?.status).toBe("held");
  });

  it("treats a release refused as claim-lost as a lost claim", async () => {
    await hold(2);
    await record(lineup, kickoff, final);
    const server = fakeServer({ epoch: 2 });
    const result = await sync({ push: server.push, release: async () => ({ ok: false, reason: "claim-lost" }) });
    expect(result).toEqual({ kind: "claim-lost", orphaned: true });
    expect((await log.getClaim(MATCH))?.status).toBe("lost");
  });

  it("ignores a release the server says is premature and keeps the claim", async () => {
    await hold(2);
    await record(lineup, kickoff, final);
    const server = fakeServer({ epoch: 2 });
    const result = await sync({ push: server.push, release: async () => ({ ok: false, reason: "not-over" }) });
    expect(result).toEqual({ kind: "synced", pushed: 3, released: false });
    expect((await log.getClaim(MATCH))?.status).toBe("held");
  });
});
