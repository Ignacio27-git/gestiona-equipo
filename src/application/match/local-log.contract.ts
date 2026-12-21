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
  });
}
