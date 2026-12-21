import { beforeEach, describe, expect, it } from "vitest";

import type { MatchEvent, MatchId } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import { discardRejectedEvent } from "./discard-rejected-event";
import type { LocalEventLog } from "./local-log";
import { syncPendingEvents, type SyncTransport, type WireOutcome } from "./sync-pending-events";
import { createVolatileLocalEventLog } from "./volatile-local-log";

const MATCH = "match-1" as MatchId;
const FORMAT: MatchFormat = { playersOnField: 2, periods: 1, periodMinutes: 10, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } } };
const tap = (n: number): MatchEvent => ({ id: `e${n}`, at: n * 1_000, type: "clock-paused" });

let log: LocalEventLog;
let stored: string[];

/** A server that refuses `e3` for good and stores everything else in order. */
const transport: SyncTransport = {
  async push(_matchId, events) {
    const results: WireOutcome[] = [];
    let halted = false;
    for (const event of events) {
      if (halted) results.push({ eventId: event.id, status: "skipped" });
      else if (event.id === "e3") {
        halted = true;
        results.push({ eventId: event.id, status: "rejected", reason: "invalid", message: "refused" });
      } else {
        stored.push(event.id);
        results.push({ eventId: event.id, status: "stored", sequence: stored.length });
      }
    }
    return { ok: true, results, log: stored.map((id, index) => ({ ...tap(Number(id.slice(1))), sequence: index + 1 })) };
  },
  release: async () => ({ ok: true }),
};
const sync = () => syncPendingEvents({ log, transport, now: () => 1, format: FORMAT }, MATCH);

beforeEach(async () => {
  log = createVolatileLocalEventLog();
  stored = [];
  await log.setClaim({ matchId: MATCH, deviceId: "d", epoch: 1, status: "held", claimedAt: 0 });
  for (const n of [1, 2, 3, 4, 5]) await log.append(MATCH, tap(n));
});

describe("discardRejectedEvent (ES-4.1, S8.1-S8.4)", () => {
  it("deletes the stalled head, renumbers the rest and lets the queue upload them", async () => {
    expect(await sync()).toMatchObject({ kind: "stalled", eventId: "e3" });
    expect(await discardRejectedEvent(log, MATCH, "e3")).toEqual({ ok: true, value: undefined });
    expect((await log.pendingRecords(MATCH)).map((event) => [event.id, event.sequence])).toEqual([
      ["e4", 3],
      ["e5", 4],
    ]);
    expect(await sync()).toEqual({ kind: "synced", pushed: 2, released: false });
    expect(stored).toEqual(["e1", "e2", "e4", "e5"]);
  });

  it("refuses to discard a pending row that is not the stalled head", async () => {
    await sync();
    expect(await discardRejectedEvent(log, MATCH, "e4")).toEqual({ ok: false, error: { code: "not-head" } });
    expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e3", "e4", "e5"]);
  });

  it("refuses a synced row and an orphan", async () => {
    await sync();
    expect(await discardRejectedEvent(log, MATCH, "e1")).toEqual({ ok: false, error: { code: "not-pending" } });
    await log.orphanPending(MATCH, 1, 9);
    expect(await discardRejectedEvent(log, MATCH, "e3")).toEqual({ ok: false, error: { code: "orphan" } });
    expect(await log.orphanCount(MATCH)).toBe(3);
  });

  it("does not touch the server: the rejected event never reached it (S8.4)", async () => {
    await sync();
    await discardRejectedEvent(log, MATCH, "e3");
    expect(stored).toEqual(["e1", "e2"]);
  });

  it("keeps the row when the coach does nothing (S8.3)", async () => {
    await sync();
    expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e3", "e4", "e5"]);
  });
});
