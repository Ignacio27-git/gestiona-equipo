import { beforeEach, describe, expect, it } from "vitest";

import type { MatchEvent, MatchId, RecordedEvent } from "@/domain/match";

import type { LocalEventLog, LocalRecord } from "./local-log";

const lineup: RecordedEvent = { id: "l1", at: 0, type: "lineup-set", starters: ["a", "b"], bench: ["c"], sequence: 4 };
const kickoff: RecordedEvent = { id: "s1", at: 1_000, type: "period-started", sequence: 5 };
const pause: MatchEvent = { id: "p1", at: 2_000, type: "clock-paused" };

/** What an adapter hands the suite: an empty local log and two matches it can use. */
export interface LocalLogFixture {
  readonly log: LocalEventLog;
  readonly matchIds: readonly [MatchId, MatchId];
}

/** A local event the console would record: id `e<n>`, instant `n` seconds. */
const tap = (n: number): MatchEvent => ({ id: `e${n}`, at: n * 1_000, type: "clock-paused" });

/** The same event as the server stores it, at the server's sequence. */
const served = (n: number, sequence: number): RecordedEvent => ({ ...tap(n), sequence });

/** The server confirming the event `e<n>` at `sequence`. */
const confirm = (n: number, sequence: number) => ({ eventId: `e${n}`, sequence });

/** The local rows of a match as the seeding plan sees them. */
async function rowsOf(log: LocalEventLog, matchId: MatchId): Promise<readonly LocalRecord[]> {
  let seen: readonly LocalRecord[] = [];
  await log.adopt(matchId, (local) => {
    seen = local;
    return [];
  });
  return seen;
}

/**
 * Behavior every `LocalEventLog` must have on top of the `MatchEventStore` contract: the atomic, sequence-keeping
 * `adopt` that seeds the device from the server log and marks the rows `synced`.
 */
export function describeLocalEventLogContract(name: string, createFixture: () => Promise<LocalLogFixture>): void {
  describe(`${name} implements the LocalEventLog contract`, () => {
    let log: LocalEventLog;
    let MATCH: MatchId;
    let OTHER: MatchId;

    beforeEach(async () => {
      const fixture = await createFixture();
      log = fixture.log;
      [MATCH, OTHER] = fixture.matchIds;
    });

    it("adopts the planned events keeping their server sequences and returns the whole log", async () => {
      const adopted = await log.adopt(MATCH, () => [lineup, kickoff]);
      expect(adopted).toEqual([lineup, kickoff]);
      expect(await log.list(MATCH)).toEqual([lineup, kickoff]);
    });

    it("stores the adopted rows as synced and a fresh append as pending", async () => {
      await log.adopt(MATCH, () => [lineup]);
      await log.append(MATCH, pause);
      const rows = await rowsOf(log, MATCH);
      expect(rows.map((row) => [row.id, row.syncState])).toEqual([
        ["l1", "synced"],
        ["p1", "pending"],
      ]);
    });

    it("hands the plan the current local rows and adopts only what it returns", async () => {
      await log.append(MATCH, pause);
      let planned: readonly LocalRecord[] = [];
      const adopted = await log.adopt(MATCH, (local) => {
        planned = local;
        return [];
      });
      expect(planned).toEqual([{ ...pause, sequence: 1, syncState: "pending" }]);
      expect(adopted).toEqual([{ ...pause, sequence: 1 }]);
    });

    it("continues the sequence after the adopted events", async () => {
      await log.adopt(MATCH, () => [lineup, kickoff]);
      const appended = await log.append(MATCH, pause);
      expect(appended).toEqual({ ok: true, value: { ...pause, sequence: 6 } });
    });

    it("adopts atomically: a plan that throws leaves the log untouched", async () => {
      await log.append(MATCH, pause);
      await expect(
        log.adopt(MATCH, () => {
          throw new Error("plan failed");
        }),
      ).rejects.toThrow("plan failed");
      expect(await log.list(MATCH)).toEqual([{ ...pause, sequence: 1 }]);
    });

    it("keeps matches apart when adopting", async () => {
      await log.adopt(MATCH, () => [lineup]);
      expect(await log.list(OTHER)).toEqual([]);
      await log.adopt(OTHER, () => [kickoff]);
      expect(await log.list(MATCH)).toEqual([lineup]);
      expect(await log.list(OTHER)).toEqual([kickoff]);
    });

    it("does not keep a reference to the events the plan returned", async () => {
      const mutable: RecordedEvent = { id: "l9", at: 0, type: "lineup-set", starters: ["a"], bench: [], sequence: 1 };
      await log.adopt(MATCH, () => [mutable]);
      if (mutable.type === "lineup-set") (mutable.starters as string[]).push("intruder");
      expect(await log.list(MATCH)).toEqual([{ id: "l9", at: 0, type: "lineup-set", starters: ["a"], bench: [], sequence: 1 }]);
    });

    describe("markSynced (LES-8)", () => {
      it("marks confirmed rows synced with the server sequences (S17)", async () => {
        await log.append(MATCH, tap(1));
        await log.append(MATCH, tap(2));
        await log.append(MATCH, tap(3));
        const result = await log.markSynced(
          MATCH,
          [confirm(1, 1), confirm(2, 2), confirm(3, 3)],
          [served(1, 1), served(2, 2), served(3, 3)],
          9_000,
        );
        expect(result).toEqual({ ok: true, value: [served(1, 1), served(2, 2), served(3, 3)] });
        expect((await rowsOf(log, MATCH)).map((row) => row.syncState)).toEqual(["synced", "synced", "synced"]);
        expect(await log.pendingCount(MATCH)).toBe(0);
      });

      it("rewrites local 1..3 to the server's 4..6 and adopts the earlier server events, gapless (S58, S18)", async () => {
        for (const n of [1, 2, 3]) await log.append(MATCH, tap(n));
        const earlier = [served(11, 1), served(12, 2), served(13, 3)];
        const result = await log.markSynced(
          MATCH,
          [confirm(1, 4), confirm(2, 5), confirm(3, 6)],
          [...earlier, served(1, 4), served(2, 5), served(3, 6)],
          9_000,
        );
        expect(result.ok && result.value.map((event) => [event.id, event.sequence])).toEqual([
          ["e11", 1],
          ["e12", 2],
          ["e13", 3],
          ["e1", 4],
          ["e2", 5],
          ["e3", 6],
        ]);
        expect((await rowsOf(log, MATCH)).every((row) => row.syncState === "synced")).toBe(true);
      });

      it("keeps the unconfirmed rows pending, in order and renumbered right after the synced ones (S19, S20)", async () => {
        for (const n of [1, 2, 3]) await log.append(MATCH, tap(n));
        const result = await log.markSynced(MATCH, [confirm(1, 3)], [served(11, 1), served(12, 2), served(1, 3)], 9_000);
        expect(result.ok && result.value.map((event) => [event.id, event.sequence])).toEqual([
          ["e11", 1],
          ["e12", 2],
          ["e1", 3],
          ["e2", 4],
          ["e3", 5],
        ]);
        expect((await rowsOf(log, MATCH)).map((row) => row.syncState)).toEqual(["synced", "synced", "synced", "pending", "pending"]);
        expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e2", "e3"]);
      });

      it("never adopts a server event the device already holds as pending", async () => {
        for (const n of [1, 2]) await log.append(MATCH, tap(n));
        await log.markSynced(MATCH, [confirm(1, 1)], [served(1, 1), served(2, 2)], 9_000);
        expect((await log.pendingRecords(MATCH)).map((event) => [event.id, event.sequence])).toEqual([["e2", 2]]);
        expect(await log.list(MATCH)).toHaveLength(2);
      });

      it("is idempotent: the same confirmation twice changes nothing (S59)", async () => {
        for (const n of [1, 2]) await log.append(MATCH, tap(n));
        const args = [MATCH, [confirm(1, 3), confirm(2, 4)], [served(11, 1), served(12, 2), served(1, 3), served(2, 4)], 9_000] as const;
        const first = await log.markSynced(...args);
        const second = await log.markSynced(...args);
        expect(second).toEqual(first);
        expect((await log.list(MATCH)).map((event) => event.id)).toEqual(["e11", "e12", "e1", "e2"]);
      });

      it("lets the next append continue after the rewritten maximum without a gap (S61)", async () => {
        for (const n of [1, 2, 3]) await log.append(MATCH, tap(n));
        await log.markSynced(MATCH, [confirm(1, 4), confirm(2, 5), confirm(3, 6)], [], 9_000);
        expect(await log.append(MATCH, tap(4))).toEqual({ ok: true, value: { ...tap(4), sequence: 7 } });
      });

      it("reports a sequence held by another synced event as an error value and writes nothing (S61.1, S60)", async () => {
        await log.adopt(MATCH, () => [served(11, 1)]);
        await log.append(MATCH, tap(1));
        await log.append(MATCH, tap(2));
        const before = await log.list(MATCH);
        const result = await log.markSynced(MATCH, [confirm(1, 5), confirm(2, 1)], [], 9_000);
        expect(result).toEqual({ ok: false, error: { code: "sequence-collision", eventId: "e2", sequence: 1 } });
        expect(await log.list(MATCH)).toEqual(before);
        expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e1", "e2"]);
      });

      it("leaves the other match alone", async () => {
        await log.append(MATCH, tap(1));
        await log.append(OTHER, tap(1));
        await log.markSynced(MATCH, [confirm(1, 1)], [served(1, 1)], 9_000);
        expect(await log.pendingCount(OTHER)).toBe(1);
        expect(await log.pendingCount(MATCH)).toBe(0);
      });
    });

    describe("pending queries (LES-10)", () => {
      it("lists, counts and reports the pending rows of a match (S64)", async () => {
        await log.adopt(MATCH, () => [served(11, 1), served(12, 2), served(13, 3)]);
        await log.append(MATCH, tap(1));
        await log.append(MATCH, tap(2));
        expect((await log.pendingRecords(MATCH)).map((event) => [event.id, event.sequence])).toEqual([
          ["e1", 4],
          ["e2", 5],
        ]);
        expect(await log.pendingCount(MATCH)).toBe(2);
        expect(await log.isFullySynced(MATCH)).toBe(false);
        expect(await log.isFullySynced(OTHER)).toBe(true);
        expect(await log.pendingCount(OTHER)).toBe(0);
      });

      it("counts the pending rows of every match when no match is given", async () => {
        await log.append(MATCH, tap(1));
        await log.append(MATCH, tap(2));
        await log.append(OTHER, tap(1));
        expect(await log.pendingCount()).toBe(3);
      });

      it("lists exactly the matches with pending rows, with their counts (S64.3)", async () => {
        const THIRD = "match-3" as MatchId;
        await log.append(MATCH, tap(1));
        await log.append(MATCH, tap(2));
        await log.adopt(OTHER, () => [served(11, 1)]);
        await log.append(THIRD, tap(1));
        await log.orphanPending(THIRD, 1, 5_000);
        expect(await log.listMatchesWithPending()).toEqual([{ matchId: MATCH, pending: 2 }]);
      });
    });

    describe("orphans (MRC-5, LES-10)", () => {
      it("moves every pending row to the orphans store in one step and keeps the synced rows (S64.4)", async () => {
        await log.adopt(MATCH, () => [served(11, 1)]);
        await log.append(MATCH, tap(1));
        await log.append(MATCH, tap(2));
        await log.orphanPending(MATCH, 3, 7_000);
        expect(await log.list(MATCH)).toEqual([served(11, 1)]);
        expect(await log.pendingRecords(MATCH)).toEqual([]);
        expect(await log.listOrphans(MATCH)).toEqual([
          { matchId: MATCH, eventId: "e1", epoch: 3, event: tap(1), localSequence: 2, orphanedAt: 7_000 },
          { matchId: MATCH, eventId: "e2", epoch: 3, event: tap(2), localSequence: 3, orphanedAt: 7_000 },
        ]);
      });

      it("lets the log adopt server rows at the sequences the orphans used to hold (S64.4)", async () => {
        await log.append(MATCH, tap(1));
        await log.orphanPending(MATCH, 1, 7_000);
        const adopted = await log.adopt(MATCH, () => [served(21, 1), served(22, 2)]);
        expect(adopted.map((event) => [event.id, event.sequence])).toEqual([
          ["e21", 1],
          ["e22", 2],
        ]);
        expect((await log.listOrphans(MATCH)).map((orphan) => orphan.eventId)).toEqual(["e1"]);
      });

      it("keeps orphans out of every pending query and out of the log (S45.1)", async () => {
        await log.append(MATCH, tap(1));
        await log.orphanPending(MATCH, 1, 7_000);
        expect(await log.list(MATCH)).toEqual([]);
        expect(await log.pendingCount(MATCH)).toBe(0);
        expect(await log.pendingCount()).toBe(0);
        expect(await log.isFullySynced(MATCH)).toBe(true);
        expect(await log.listMatchesWithPending()).toEqual([]);
      });

      it("counts orphans per match and in total (S64.5)", async () => {
        await log.append(MATCH, tap(1));
        await log.append(MATCH, tap(2));
        await log.append(OTHER, tap(1));
        await log.orphanPending(MATCH, 1, 7_000);
        await log.orphanPending(OTHER, 1, 7_000);
        expect(await log.orphanCount(MATCH)).toBe(2);
        expect(await log.orphanCount(OTHER)).toBe(1);
        expect(await log.orphanCount()).toBe(3);
        expect(await log.orphanCounts()).toEqual(
          expect.arrayContaining([
            { matchId: MATCH, orphans: 2 },
            { matchId: OTHER, orphans: 1 },
          ]),
        );
      });

      it("lists the orphans of two epochs in local order and never takes them back", async () => {
        await log.append(MATCH, tap(1));
        await log.orphanPending(MATCH, 1, 5_000);
        await log.append(MATCH, tap(2));
        await log.orphanPending(MATCH, 2, 6_000);
        expect((await log.listOrphans(MATCH)).map((orphan) => [orphan.eventId, orphan.epoch])).toEqual([
          ["e1", 1],
          ["e2", 2],
        ]);
        await log.orphanPending(MATCH, 3, 8_000);
        expect(await log.orphanCount(MATCH)).toBe(2);
      });

      it("orphans only the given match", async () => {
        await log.append(MATCH, tap(1));
        await log.append(OTHER, tap(1));
        await log.orphanPending(MATCH, 1, 7_000);
        expect(await log.pendingCount(OTHER)).toBe(1);
        expect(await log.listOrphans(OTHER)).toEqual([]);
      });
    });

    describe("discardRejected (ES-4.1, PD-5)", () => {
      beforeEach(async () => {
        await log.adopt(MATCH, () => [served(11, 1)]);
        for (const n of [1, 2, 3]) await log.append(MATCH, tap(n));
      });

      it("deletes only the stalled head and renumbers the later pending rows contiguously (S8.1, S64.2)", async () => {
        expect(await log.discardRejected(MATCH, "e1")).toEqual({ ok: true, value: undefined });
        expect((await log.list(MATCH)).map((event) => [event.id, event.sequence])).toEqual([
          ["e11", 1],
          ["e2", 2],
          ["e3", 3],
        ]);
        expect((await log.pendingRecords(MATCH)).map((event) => event.id)).toEqual(["e2", "e3"]);
        expect(await log.append(MATCH, tap(4))).toEqual({ ok: true, value: { ...tap(4), sequence: 4 } });
      });

      it("refuses a pending row that is not the head and changes nothing (S8.2)", async () => {
        const before = await log.list(MATCH);
        expect(await log.discardRejected(MATCH, "e2")).toEqual({ ok: false, error: { code: "not-head" } });
        expect(await log.list(MATCH)).toEqual(before);
      });

      it("refuses a synced row (S8.2)", async () => {
        const before = await log.list(MATCH);
        expect(await log.discardRejected(MATCH, "e11")).toEqual({ ok: false, error: { code: "not-pending" } });
        expect(await log.list(MATCH)).toEqual(before);
      });

      it("refuses an orphan and an unknown id (S8.2)", async () => {
        await log.orphanPending(MATCH, 1, 5_000);
        await log.append(MATCH, tap(9));
        expect(await log.discardRejected(MATCH, "e1")).toEqual({ ok: false, error: { code: "orphan" } });
        expect(await log.discardRejected(MATCH, "nope")).toEqual({ ok: false, error: { code: "unknown" } });
        expect(await log.orphanCount(MATCH)).toBe(3);
        expect(await log.pendingCount(MATCH)).toBe(1);
      });

      it("discards the last pending row without renumbering anything else", async () => {
        await log.markSynced(MATCH, [confirm(1, 2), confirm(2, 3)], [], 9_000);
        expect(await log.discardRejected(MATCH, "e3")).toEqual({ ok: true, value: undefined });
        expect((await log.list(MATCH)).map((event) => event.id)).toEqual(["e11", "e1", "e2"]);
      });
    });

    describe("claims and device id (MRC-1, LES-9)", () => {
      it("answers null for a match without a local claim and stores one per match", async () => {
        expect(await log.getClaim(MATCH)).toBeNull();
        const claim = { matchId: MATCH, deviceId: "dev-1", epoch: 2, status: "held", claimedAt: 5_000 } as const;
        await log.setClaim(claim);
        expect(await log.getClaim(MATCH)).toEqual(claim);
        expect(await log.getClaim(OTHER)).toBeNull();
      });

      it("replaces the claim of a match and hands out copies", async () => {
        await log.setClaim({ matchId: MATCH, deviceId: "dev-1", epoch: 2, status: "held", claimedAt: 5_000 });
        await log.setClaim({ matchId: MATCH, deviceId: "dev-1", epoch: 2, status: "lost", claimedAt: 5_000 });
        const claim = await log.getClaim(MATCH);
        expect(claim?.status).toBe("lost");
        if (claim !== null) (claim as { epoch: number }).epoch = 99;
        expect((await log.getClaim(MATCH))?.epoch).toBe(2);
      });

      it("creates the device id once, even when asked concurrently (S33)", async () => {
        const ids = await Promise.all([1, 2, 3, 4, 5].map(() => log.getOrCreateDeviceId()));
        expect(new Set(ids).size).toBe(1);
        expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
        expect(await log.getOrCreateDeviceId()).toBe(ids[0]);
      });
    });

    describe("purges (ES-10, ES-11.1, LES-6)", () => {
      const released = (matchId: MatchId) => ({ matchId, deviceId: "dev-1", epoch: 1, status: "released", claimedAt: 1 }) as const;
      const held = (matchId: MatchId) => ({ matchId, deviceId: "dev-1", epoch: 1, status: "held", claimedAt: 1 }) as const;

      it("deletes the rows of a released match with nothing pending and nothing mounted (S22)", async () => {
        await log.adopt(OTHER, () => [served(11, 1)]);
        await log.setClaim(released(OTHER));
        expect(await log.purgeSettledMatches(MATCH)).toEqual([OTHER]);
        expect(await log.list(OTHER)).toEqual([]);
      });

      it("keeps a released match that still has a pending row (S23)", async () => {
        await log.append(OTHER, tap(1));
        await log.setClaim(released(OTHER));
        expect(await log.purgeSettledMatches(MATCH)).toEqual([]);
        expect(await log.pendingCount(OTHER)).toBe(1);
      });

      it("keeps a synced match that is not released (S24)", async () => {
        await log.adopt(OTHER, () => [served(11, 1)]);
        await log.setClaim(held(OTHER));
        expect(await log.purgeSettledMatches(MATCH)).toEqual([]);
        expect(await log.list(OTHER)).toHaveLength(1);
      });

      it("keeps a synced match with no local claim at all", async () => {
        await log.adopt(OTHER, () => [served(11, 1)]);
        expect(await log.purgeSettledMatches(MATCH)).toEqual([]);
        expect(await log.list(OTHER)).toHaveLength(1);
      });

      it("never touches the mounted match even when it is settled (S25.1)", async () => {
        await log.adopt(MATCH, () => [served(11, 1)]);
        await log.setClaim(released(MATCH));
        expect(await log.purgeSettledMatches(MATCH)).toEqual([]);
        expect(await log.list(MATCH)).toHaveLength(1);
      });

      it("keeps the orphans of a settled match and the claim that lets the console show them (S25, S57.3)", async () => {
        await log.adopt(OTHER, () => [served(11, 1)]);
        await log.append(OTHER, tap(1));
        await log.orphanPending(OTHER, 1, 5_000);
        await log.setClaim(released(OTHER));
        await log.purgeSettledMatches(MATCH);
        expect(await log.list(OTHER)).toEqual([]);
        expect(await log.orphanCount(OTHER)).toBe(1);
        expect((await log.getClaim(OTHER))?.status).toBe("released");
      });

      it("deletes every match with no pending row together with its orphans and claim, and keeps the pending match (S26.1, S26.6, S26.7)", async () => {
        await log.adopt(MATCH, () => [served(11, 1)]);
        await log.setClaim(held(MATCH));
        await log.append(MATCH, tap(5));
        await log.append(MATCH, tap(6));
        await log.orphanPending(MATCH, 0, 4_000);
        await log.append(MATCH, tap(7));
        await log.adopt(OTHER, () => [served(21, 1)]);
        await log.append(OTHER, tap(1));
        await log.append(OTHER, tap(2));
        await log.orphanPending(OTHER, 1, 4_000);
        await log.setClaim(held(OTHER));

        expect(await log.purgeMatchesWithoutPending()).toEqual({ matchIds: [OTHER], orphans: 2 });
        expect(await log.list(OTHER)).toEqual([]);
        expect(await log.orphanCount(OTHER)).toBe(0);
        expect(await log.getClaim(OTHER)).toBeNull();

        expect(await log.pendingCount(MATCH)).toBe(1);
        expect(await log.orphanCount(MATCH)).toBe(2);
        expect((await log.getClaim(MATCH))?.status).toBe("held");
        expect(await log.list(MATCH)).toHaveLength(2);
      });

      it("purges a match that only has orphans and claims, and deletes everything when nothing is pending (S26.2)", async () => {
        await log.append(MATCH, tap(1));
        await log.orphanPending(MATCH, 1, 4_000);
        await log.setClaim({ matchId: MATCH, deviceId: "dev-1", epoch: 1, status: "lost", claimedAt: 1 });
        await log.adopt(OTHER, () => [served(21, 1)]);
        const purged = await log.purgeMatchesWithoutPending();
        expect([...purged.matchIds].sort()).toEqual([MATCH, OTHER].sort());
        expect(purged.orphans).toBe(1);
        expect(await log.orphanCount()).toBe(0);
        expect(await log.getClaim(MATCH)).toBeNull();
        expect(await log.list(OTHER)).toEqual([]);
      });

      it("deletes nothing when every match has pending rows (S64.1)", async () => {
        await log.append(MATCH, tap(1));
        expect(await log.purgeMatchesWithoutPending()).toEqual({ matchIds: [], orphans: 0 });
        expect(await log.purgeSettledMatches(OTHER)).toEqual([]);
        expect(await log.pendingCount(MATCH)).toBe(1);
      });
    });
  });
}
