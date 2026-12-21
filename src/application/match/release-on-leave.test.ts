import { beforeEach, describe, expect, it } from "vitest";

import type { MatchEvent, MatchId } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import type { LocalEventLog } from "./local-log";
import { planLeaveRelease, settleLeaveRelease } from "./release-on-leave";
import { createVolatileLocalEventLog } from "./volatile-local-log";

const MATCH = "match-1" as MatchId;
const DEVICE = "device-1";
const MIN = 60_000;
const SHORT: MatchFormat = {
  playersOnField: 2,
  periods: 1,
  periodMinutes: 10,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a", "b"], bench: [] };
const kickoff: MatchEvent = { id: "k", at: 0, type: "period-started" };
const final: MatchEvent = { id: "f", at: 10 * MIN, type: "period-ended" };
const tap: MatchEvent = { id: "t", at: 11 * MIN, type: "clock-paused" };

let log: LocalEventLog;
const deps = () => ({ log, format: SHORT });

async function hold(epoch = 2) {
  await log.setClaim({ matchId: MATCH, deviceId: DEVICE, epoch, status: "held", claimedAt: 1 });
}

/** The server confirmed these rows: they become synced at the sequences they were stored at. */
async function synced(...events: MatchEvent[]) {
  for (const event of events) await log.append(MATCH, event);
  await log.markSynced(
    MATCH,
    events.map((event, index) => ({ eventId: event.id, sequence: index + 1 })),
    [],
    1,
  );
}

beforeEach(() => {
  log = createVolatileLocalEventLog();
});

describe("planLeaveRelease (MRC-7, PD-8)", () => {
  it("offers the claim token of an ended, fully synced match whose claim is held (S49)", async () => {
    await hold(5);
    await synced(lineup, kickoff, final);
    expect(await planLeaveRelease(deps(), MATCH)).toEqual({ deviceId: DEVICE, epoch: 5 });
  });

  it("offers nothing while a row is still pending: leaving keeps the claim (S49.4, S51)", async () => {
    await hold();
    await synced(lineup, kickoff, final);
    await log.append(MATCH, tap);
    expect(await planLeaveRelease(deps(), MATCH)).toBeNull();
  });

  it("offers nothing for a match that has not ended (S49.7)", async () => {
    await hold();
    await synced(lineup, kickoff);
    expect(await planLeaveRelease(deps(), MATCH)).toBeNull();
  });

  it("offers nothing without a held claim: never claimed, released or lost", async () => {
    await synced(lineup, kickoff, final);
    expect(await planLeaveRelease(deps(), MATCH)).toBeNull();
    for (const status of ["released", "lost"] as const) {
      await log.setClaim({ matchId: MATCH, deviceId: DEVICE, epoch: 2, status, claimedAt: 1 });
      expect(await planLeaveRelease(deps(), MATCH)).toBeNull();
    }
  });

  it("does not count orphans as pending", async () => {
    await hold(2);
    await synced(lineup, kickoff, final);
    await log.append(MATCH, tap);
    await log.orphanPending(MATCH, 2, 10);
    await hold(3);
    expect(await planLeaveRelease(deps(), MATCH)).toEqual({ deviceId: DEVICE, epoch: 3 });
  });

  it("never throws: a failing log means no release", async () => {
    const broken = { ...log, getClaim: async () => Promise.reject(new Error("closed")) } as LocalEventLog;
    expect(await planLeaveRelease({ ...deps(), log: broken }, MATCH)).toBeNull();
  });
});

describe("settleLeaveRelease", () => {
  const FENCE = { deviceId: DEVICE, epoch: 5 };

  it("marks the local claim released and keeps the epoch when the server released it (S49, S49.1)", async () => {
    await hold(5);
    expect(await settleLeaveRelease(deps(), MATCH, FENCE, { ok: true })).toBe("released");
    expect(await log.getClaim(MATCH)).toEqual({ matchId: MATCH, deviceId: DEVICE, epoch: 5, status: "released", claimedAt: 1 });
  });

  it("leaves a claim alone that moved to another epoch meanwhile", async () => {
    await hold(6);
    expect(await settleLeaveRelease(deps(), MATCH, FENCE, { ok: true })).toBe("kept");
    expect((await log.getClaim(MATCH))?.status).toBe("held");
  });

  it.each(["claim-lost", "not-over", "unavailable", "session-expired"] as const)("keeps the local claim when the release fails with %s (best effort; the next open reconciles it with the server)", async (reason) => {
    await hold(5);
    expect(await settleLeaveRelease(deps(), MATCH, FENCE, { ok: false, reason })).toBe("kept");
    expect((await log.getClaim(MATCH))?.status).toBe("held");
  });
});
