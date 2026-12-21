import { describe, expect, it } from "vitest";

import type { Match, MatchId } from "@/domain/match";
import { COACH, liveSetup } from "@/infrastructure/memory/match-fixture";
import { createInMemoryRecordingClaims } from "@/infrastructure/memory/in-memory-claims";

import {
  applyClaimResponse,
  claimRecording,
  handleClaimLost,
  RecordingClaimLostError,
  releaseRecording,
  takeOverRecording,
  type ClaimLedger,
  type ClaimOutcome,
  type LocalClaim,
} from "./recording-claim";
import { saveMatch } from "./save-match";

const DEVICE_A = "a0000000-0000-4000-8000-00000000000a";
const DEVICE_B = "b0000000-0000-4000-8000-00000000000b";
const OTHER_COACH = { userId: "u-other", isClubAdmin: false };

async function setup() {
  const s = await liveSetup();
  const claims = createInMemoryRecordingClaims();
  const saved = await saveMatch(s.deps, COACH, { teamId: s.teamId, opponent: "Betis", isHome: true, date: "2026-12-20" });
  if (!saved.ok) throw new Error("fixture failed");
  const match: Match = saved.value;
  return { s, match, claims, deps: { ...s.deps, claims } };
}

async function endMatch(events: { append(matchId: MatchId, event: never): Promise<unknown> }, matchId: MatchId): Promise<void> {
  const log = [
    { id: "s1", at: 1_000, type: "period-started" },
    { id: "p1", at: 2_000, type: "period-ended" },
    { id: "s2", at: 3_000, type: "period-started" },
    { id: "p2", at: 4_000, type: "period-ended" },
  ];
  for (const event of log) await events.append(matchId, event as never);
}

describe("claimRecording", () => {
  it("grants the first claim and keeps the epoch when the same device asks again (S34, S35)", async () => {
    const { s, match, deps } = await setup();
    const input = { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A };

    expect(await claimRecording(deps, COACH, input)).toEqual({ ok: true, value: { status: "granted", epoch: 1 } });
    expect(await claimRecording(deps, COACH, input)).toEqual({ ok: true, value: { status: "granted", epoch: 1 } });
  });

  it("reports another device's claim without changing it (S37)", async () => {
    const { s, match, deps } = await setup();
    await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A });

    const answer = await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B });

    expect(answer).toMatchObject({ ok: true, value: { status: "held-by-other", epoch: 1 } });
  });

  it("refuses without a session, for an unknown match and for a malformed device id", async () => {
    const { s, match, deps } = await setup();
    const input = { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A };

    expect(await claimRecording(deps, null, input)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(await claimRecording(deps, COACH, { ...input, matchId: "a0000000-0000-4000-8000-0000000000ff" })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(await claimRecording(deps, COACH, { ...input, deviceId: "not-a-uuid" })).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "deviceId", code: "required" }] },
    });
  });
});

describe("takeOverRecording", () => {
  it("moves the claim and raises the epoch when the expected epoch is still current (S41, S43)", async () => {
    const { s, match, deps } = await setup();
    await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A });

    const answer = await takeOverRecording(deps, OTHER_COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B, expectedEpoch: 1 });

    expect(answer).toEqual({ ok: true, value: { epoch: 2 } });
    expect(await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B })).toMatchObject({
      value: { status: "granted", epoch: 2 },
    });
  });

  it("maps a moved epoch to claim-lost so the client re-reads the claim (S43.2)", async () => {
    const { s, match, deps } = await setup();
    await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A });
    await takeOverRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B, expectedEpoch: 1 });

    const stale = await takeOverRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A, expectedEpoch: 1 });

    expect(stale).toEqual({ ok: false, error: { kind: "claim-lost" } });
  });

  it("rejects a malformed expected epoch before reaching the store", async () => {
    const { s, match, deps } = await setup();

    const answer = await takeOverRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B, expectedEpoch: 1.5 });

    expect(answer).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "epoch", code: "not-integer" }] } });
  });
});

describe("releaseRecording", () => {
  it("refuses a match that is not over (S51.1) and keeps the claim", async () => {
    const { s, match, deps } = await setup();
    await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A });
    await s.events.append(match.id, { id: "s1", at: 1_000, type: "period-started" });

    const answer = await releaseRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A, epoch: 1 });

    expect(answer).toEqual({ ok: false, error: { kind: "match-not-over" } });
    expect(await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B })).toMatchObject({
      value: { status: "held-by-other" },
    });
  });

  it("releases an ended match and the next claim gets the next epoch (S49, S49.1)", async () => {
    const { s, match, deps } = await setup();
    await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A });
    await endMatch(s.events, match.id);

    const answer = await releaseRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A, epoch: 1 });

    expect(answer).toEqual({ ok: true, value: { released: true } });
    expect(await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B })).toEqual({
      ok: true,
      value: { status: "granted", epoch: 2 },
    });
  });

  it("maps a release from a device that lost the claim to claim-lost", async () => {
    const { s, match, deps } = await setup();
    await claimRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A });
    await takeOverRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_B, expectedEpoch: 1 });
    await endMatch(s.events, match.id);

    const answer = await releaseRecording(deps, COACH, { teamId: s.teamId, matchId: match.id, deviceId: DEVICE_A, epoch: 1 });

    expect(answer).toEqual({ ok: false, error: { kind: "claim-lost" } });
  });
});

describe("RecordingClaimLostError", () => {
  it("is an Error the adapters throw and the use cases recognize", () => {
    const error = new RecordingClaimLostError();
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("RecordingClaimLostError");
  });
});

/** A local ledger over plain maps: the claim per match and the rows moved to the orphans store. */
function ledger(initial: LocalClaim | null = null) {
  const claims = new Map<string, LocalClaim>(initial === null ? [] : [[initial.matchId, initial]]);
  const orphaned: { matchId: string; epoch: number; at: number }[] = [];
  const port: ClaimLedger = {
    async getClaim(matchId) {
      return claims.get(matchId) ?? null;
    },
    async setClaim(claim) {
      claims.set(claim.matchId, claim);
    },
    async orphanPending(matchId, epoch, orphanedAt) {
      orphaned.push({ matchId, epoch, at: orphanedAt });
    },
  };
  return { port, claims, orphaned };
}

const held = (epoch: number): LocalClaim => ({ matchId: "m1", deviceId: DEVICE_A, epoch, status: "held", claimedAt: 100 });
const NOW = 5_000;

describe("applyClaimResponse", () => {
  it("stores a first claim as held and orphans nothing; legacy pending rows stay pending (S45.4)", async () => {
    const l = ledger();

    const outcome = await applyClaimResponse(l.port, "m1", DEVICE_A, { status: "granted", epoch: 1 }, NOW);

    expect(outcome).toEqual({ kind: "held", claim: { matchId: "m1", deviceId: DEVICE_A, epoch: 1, status: "held", claimedAt: NOW } });
    expect(l.claims.get("m1")).toEqual({ matchId: "m1", deviceId: DEVICE_A, epoch: 1, status: "held", claimedAt: NOW });
    expect(l.orphaned).toEqual([]);
  });

  it("keeps the pending rows and the claim time when the same epoch is granted again (S35)", async () => {
    const l = ledger(held(2));

    const outcome = await applyClaimResponse(l.port, "m1", DEVICE_A, { status: "granted", epoch: 2 }, NOW);

    expect(outcome).toEqual({ kind: "held", claim: held(2) });
    expect(l.orphaned).toEqual([]);
    expect(l.claims.get("m1")).toEqual(held(2));
  });

  it("orphans the pending rows of the old epoch before storing a different granted epoch (S45.2)", async () => {
    const l = ledger(held(1));

    const outcome = await applyClaimResponse(l.port, "m1", DEVICE_A, { status: "granted", epoch: 3 }, NOW);

    expect(l.orphaned).toEqual([{ matchId: "m1", epoch: 1, at: NOW }]);
    expect(outcome).toMatchObject({ kind: "held", claim: { epoch: 3, status: "held", claimedAt: NOW } });
    expect(l.claims.get("m1")).toMatchObject({ epoch: 3, status: "held" });
  });

  it("keeps the pending rows when the next epoch is granted: only this device's own release can sit between the two (PD-8)", async () => {
    const l = ledger(held(2));

    const outcome = await applyClaimResponse(l.port, "m1", DEVICE_A, { status: "granted", epoch: 3 }, NOW);

    expect(l.orphaned).toEqual([]);
    expect(outcome).toEqual({ kind: "held", claim: { matchId: "m1", deviceId: DEVICE_A, epoch: 3, status: "held", claimedAt: NOW } });
    expect(l.claims.get("m1")).toEqual({ matchId: "m1", deviceId: DEVICE_A, epoch: 3, status: "held", claimedAt: NOW });
  });

  it("still orphans when two or more epochs went by: another device held the match in between", async () => {
    const l = ledger(held(2));

    await applyClaimResponse(l.port, "m1", DEVICE_A, { status: "granted", epoch: 4 }, NOW);

    expect(l.orphaned).toEqual([{ matchId: "m1", epoch: 2, at: NOW }]);
  });

  it("does not orphan again when the earlier claim was already lost, and stores the new epoch", async () => {
    const l = ledger({ ...held(1), status: "lost" });

    await applyClaimResponse(l.port, "m1", DEVICE_A, { status: "granted", epoch: 3 }, NOW);

    expect(l.orphaned).toEqual([]);
    expect(l.claims.get("m1")).toMatchObject({ epoch: 3, status: "held" });
  });

  it("orphans and marks the claim lost when another device holds a match this device held", async () => {
    const l = ledger(held(1));

    const outcome = await applyClaimResponse(
      l.port,
      "m1",
      DEVICE_A,
      { status: "held-by-other", epoch: 2, claimedAt: "2026-12-21T10:00:00Z", syncedAt: null },
      NOW,
    );

    expect(l.orphaned).toEqual([{ matchId: "m1", epoch: 1, at: NOW }]);
    expect(l.claims.get("m1")).toMatchObject({ epoch: 1, status: "lost" });
    expect(outcome).toEqual<ClaimOutcome>({
      kind: "held-by-other",
      epoch: 2,
      claimedAt: "2026-12-21T10:00:00Z",
      syncedAt: null,
      orphaned: true,
    });
  });

  it("reports held-by-other without touching a device that never held a claim (legacy rows stay pending)", async () => {
    const l = ledger();

    const outcome = await applyClaimResponse(l.port, "m1", DEVICE_A, { status: "held-by-other", epoch: 4, claimedAt: null, syncedAt: "2026-12-21T11:00:00Z" }, NOW);

    expect(outcome).toEqual({ kind: "held-by-other", epoch: 4, claimedAt: null, syncedAt: "2026-12-21T11:00:00Z", orphaned: false });
    expect(l.orphaned).toEqual([]);
    expect(l.claims.size).toBe(0);
  });
});

describe("handleClaimLost", () => {
  it("orphans the pending rows of the held epoch and marks the claim lost", async () => {
    const l = ledger(held(1));

    expect(await handleClaimLost(l.port, "m1", NOW)).toBe(true);

    expect(l.orphaned).toEqual([{ matchId: "m1", epoch: 1, at: NOW }]);
    expect(l.claims.get("m1")).toMatchObject({ epoch: 1, status: "lost" });
  });

  it("does nothing for a claim that is not held or unknown", async () => {
    const lost = ledger({ ...held(1), status: "lost" });
    const unknown = ledger();

    expect(await handleClaimLost(lost.port, "m1", NOW)).toBe(false);
    expect(await handleClaimLost(unknown.port, "m1", NOW)).toBe(false);
    expect(lost.orphaned).toEqual([]);
    expect(unknown.orphaned).toEqual([]);
  });
});
