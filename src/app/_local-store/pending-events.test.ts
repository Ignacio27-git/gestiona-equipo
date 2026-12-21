import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { MatchEvent, MatchId } from "@/domain/match";

const device = vi.hoisted(() => ({ log: null as LocalEventLog | null, fail: false }));
vi.mock("./local-event-log", () => ({
  openLocalEventLog: async () => {
    if (device.fail) throw new Error("blocked");
    return { log: device.log!, durable: true };
  },
}));

import { planSignInPurge, purgeMatchesWithoutPending, purgeSettled, readDeviceUnsent, readMatchPending } from "./pending-events";

const M1 = "m1" as MatchId;
const M2 = "m2" as MatchId;
const M3 = "m3" as MatchId;
const tap = (n: number): MatchEvent => ({ id: `e${n}`, at: n, type: "clock-paused" });
const held = (matchId: string, epoch = 1) => ({ matchId, deviceId: "dev", epoch, status: "held" as const, claimedAt: 0 });

/** Rows `count` pending for a match, all recorded under epoch 1. */
async function pending(matchId: MatchId, count: number, from = 1) {
  for (let n = from; n < from + count; n++) await device.log!.append(matchId, { ...tap(n), id: `${matchId}-${n}` });
}

/** `count` orphans for a match: pending rows moved out of the queue by a lost claim. */
async function orphans(matchId: MatchId, count: number) {
  await device.log!.setClaim(held(matchId));
  await pending(matchId, count, 100);
  await device.log!.orphanPending(matchId, 1, 9);
}

beforeEach(() => {
  device.log = createVolatileLocalEventLog();
  device.fail = false;
});

describe("readMatchPending (ES-12, S29-S31)", () => {
  it("counts the pending rows of that match only", async () => {
    await pending(M1, 2);
    await pending(M2, 5);
    expect(await readMatchPending(M1)).toBe(2);
    expect(await readMatchPending(M2)).toBe(5);
  });

  it("is zero for a match that only has synced rows or orphans", async () => {
    await device.log!.append(M1, tap(1));
    await device.log!.markSynced(M1, [{ eventId: "e1", sequence: 1 }], [{ ...tap(1), sequence: 1 }], 1);
    await orphans(M1, 2);
    expect(await readMatchPending(M1)).toBe(0);
  });

  it("is zero when the device log cannot be opened, never throwing", async () => {
    device.fail = true;
    expect(await readMatchPending(M1)).toBe(0);
  });
});

describe("readDeviceUnsent (ES-11)", () => {
  it("totals the pending rows and the orphans of every match", async () => {
    await pending(M1, 2);
    await pending(M2, 1);
    await orphans(M3, 3);
    expect(await readDeviceUnsent()).toEqual({ pending: 3, orphans: 3 });
  });

  it("is empty for a clean device and when the log cannot be opened", async () => {
    expect(await readDeviceUnsent()).toEqual({ pending: 0, orphans: 0 });
    device.fail = true;
    expect(await readDeviceUnsent()).toEqual({ pending: 0, orphans: 0 });
  });
});

describe("planSignInPurge (ES-11.1)", () => {
  it("counts the pending rows kept and the orphans that go with matches that have none (S26.6, S26.7)", async () => {
    await orphans(M1, 3);
    await orphans(M2, 3);
    await pending(M2, 2);
    expect(await planSignInPurge()).toEqual({ pending: 2, orphansToDelete: 3 });
  });

  it("is empty for a clean device and when the log cannot be opened", async () => {
    expect(await planSignInPurge()).toEqual({ pending: 0, orphansToDelete: 0 });
    device.fail = true;
    expect(await planSignInPurge()).toEqual({ pending: 0, orphansToDelete: 0 });
  });
});

describe("purgeMatchesWithoutPending (ES-11.1, S26.1)", () => {
  it("deletes the rows and orphans of matches with no pending row and keeps the others whole", async () => {
    await device.log!.append(M1, tap(1));
    await device.log!.markSynced(M1, [{ eventId: "e1", sequence: 1 }], [{ ...tap(1), sequence: 1 }], 1);
    await orphans(M1, 3);
    await orphans(M2, 3);
    await pending(M2, 2);
    await purgeMatchesWithoutPending();
    expect(await device.log!.list(M1)).toEqual([]);
    expect(await device.log!.orphanCount(M1)).toBe(0);
    expect(await device.log!.pendingCount(M2)).toBe(2);
    expect(await device.log!.orphanCount(M2)).toBe(3);
  });

  it("does nothing, never throwing, when the log cannot be opened", async () => {
    device.fail = true;
    await expect(purgeMatchesWithoutPending()).resolves.toBeUndefined();
  });
});

describe("purgeSettled (ES-10)", () => {
  async function synced(matchId: MatchId) {
    await device.log!.append(matchId, tap(1));
    await device.log!.markSynced(matchId, [{ eventId: "e1", sequence: 1 }], [{ ...tap(1), sequence: 1 }], 1);
  }

  it("deletes the rows of other matches that are released and fully synced, never the mounted one (S22, S25.1)", async () => {
    await synced(M1);
    await device.log!.setClaim({ ...held(M1), status: "released" });
    await synced(M2);
    await device.log!.setClaim({ ...held(M2), status: "released" });
    await purgeSettled(M2);
    expect(await device.log!.list(M1)).toEqual([]);
    expect(await device.log!.list(M2)).toHaveLength(1);
  });

  it("keeps a match with a pending row and one that is not released (S23, S24)", async () => {
    await pending(M1, 1);
    await device.log!.setClaim({ ...held(M1), status: "released" });
    await synced(M2);
    await device.log!.setClaim(held(M2));
    await purgeSettled(M3);
    expect(await device.log!.pendingCount(M1)).toBe(1);
    expect(await device.log!.list(M2)).toHaveLength(1);
  });

  it("keeps the orphans of a released match (S25)", async () => {
    await orphans(M1, 2);
    await device.log!.setClaim({ ...held(M1), status: "released" });
    await purgeSettled(M2);
    expect(await device.log!.orphanCount(M1)).toBe(2);
  });

  it("does nothing, never throwing, when the log cannot be opened", async () => {
    device.fail = true;
    await expect(purgeSettled(M1)).resolves.toBeUndefined();
  });
});
