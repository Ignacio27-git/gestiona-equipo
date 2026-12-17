import { beforeEach, describe, expect, it } from "vitest";
import type { MatchEvent, RecordedEvent } from "@/domain/match";
import type { MatchId } from "@/domain/match";
import type { MatchEventStore } from "@/application/match/event-store";

const start: MatchEvent = { id: "e1", at: 1_000, type: "period-started" };
const pause: MatchEvent = { id: "e2", at: 2_000, type: "clock-paused" };
const lineup: MatchEvent = { id: "e0", at: 0, type: "lineup-set", starters: ["a", "b"], bench: ["c"] };

function stored(result: Awaited<ReturnType<MatchEventStore["append"]>>): RecordedEvent {
  if (!result.ok) throw new Error(`append failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

/**
 * What an adapter hands the suite: an empty store, two matches the store can append to (an adapter backed by a
 * database needs real, visible matches) and the id of a match that does not exist.
 */
export interface EventStoreFixture {
  readonly store: MatchEventStore;
  readonly matchIds: readonly [MatchId, MatchId];
  readonly unknownMatchId: MatchId;
}

/**
 * Reusable behavior suite every `MatchEventStore` adapter must pass (the in-memory one, Supabase now, IndexedDB in
 * a later phase). `createFixture` returns a fresh, empty fixture each time and may be asynchronous (it can create
 * the matches the store needs).
 */
export function describeEventStoreContract(name: string, createFixture: () => Promise<EventStoreFixture>): void {
  describe(`${name} implements the MatchEventStore contract`, () => {
    let store: MatchEventStore;
    let MATCH: MatchId;
    let OTHER: MatchId;
    let UNKNOWN: MatchId;

    beforeEach(async () => {
      const fixture = await createFixture();
      store = fixture.store;
      [MATCH, OTHER] = fixture.matchIds;
      UNKNOWN = fixture.unknownMatchId;
    });

    it("assigns sequence 1, 2, ... in append order and lists them", async () => {
      expect(stored(await store.append(MATCH, start))).toEqual({ ...start, sequence: 1 });
      expect(stored(await store.append(MATCH, pause))).toEqual({ ...pause, sequence: 2 });
      expect(await store.list(MATCH)).toEqual([
        { ...start, sequence: 1 },
        { ...pause, sequence: 2 },
      ]);
    });

    it("lists in sequence order, not in event instant order", async () => {
      await store.append(MATCH, pause);
      await store.append(MATCH, start);
      expect((await store.list(MATCH)).map((event) => event.id)).toEqual(["e2", "e1"]);
    });

    it("keeps a single record when the same event is appended twice", async () => {
      const first = stored(await store.append(MATCH, start));
      await store.append(MATCH, pause);
      const retry = stored(await store.append(MATCH, { ...start }));
      expect(retry).toEqual(first);
      expect(await store.list(MATCH)).toEqual([first, { ...pause, sequence: 2 }]);
    });

    it("does not duplicate on a retry after a lost response", async () => {
      void store.append(MATCH, lineup);
      const retried = stored(await store.append(MATCH, lineup));
      expect(retried.sequence).toBe(1);
      expect(await store.list(MATCH)).toHaveLength(1);
    });

    it("returns a duplicate error value, not an exception, for the same id with other content", async () => {
      await store.append(MATCH, start);
      const clash = await store.append(MATCH, { id: "e1", at: 9_999, type: "clock-paused" });
      expect(clash).toEqual({ ok: false, error: [{ field: "eventId", code: "duplicate", eventId: "e1" }] });
      expect(await store.list(MATCH)).toEqual([{ ...start, sequence: 1 }]);
    });

    it("isolates matches, each with its own ids and sequences", async () => {
      await store.append(MATCH, start);
      await store.append(MATCH, pause);
      expect(stored(await store.append(OTHER, start)).sequence).toBe(1);
      expect(await store.list(OTHER)).toEqual([{ ...start, sequence: 1 }]);
      expect(await store.list(MATCH)).toHaveLength(2);
    });

    it("lists nothing for an unknown match", async () => {
      await store.append(MATCH, start);
      expect(await store.list(UNKNOWN)).toEqual([]);
    });

    it("hands out copies: changing a result never changes the store", async () => {
      const record = stored(await store.append(MATCH, lineup));
      (record as { at: number }).at = 123;
      const listed = await store.list(MATCH);
      (listed as RecordedEvent[]).pop();
      const first = (await store.list(MATCH))[0];
      expect(first).toEqual({ ...lineup, sequence: 1 });
      if (first?.type === "lineup-set") (first.starters as string[]).push("zzz");
      expect(await store.list(MATCH)).toEqual([{ ...lineup, sequence: 1 }]);
    });

    it("round-trips a lineup-set with its formation pair unchanged (S14)", async () => {
      const withPair: MatchEvent = {
        id: "e0",
        at: 0,
        type: "lineup-set",
        starters: ["a", "b"],
        bench: ["c"],
        formationId: "f7-3-2-1",
        slots: [
          { slotId: "gk", playerId: "a" },
          { slotId: "def-1", playerId: "b" },
        ],
      };
      await store.append(MATCH, withPair);
      expect(await store.list(MATCH)).toEqual([{ ...withPair, sequence: 1 }]);
    });

    const tactical: MatchEvent[] = [
      {
        id: "t1",
        at: 3_000,
        type: "formation-changed",
        formationId: "f7-2-3-1",
        slots: [
          { slotId: "gk", playerId: "a" },
          { slotId: "def-1", playerId: "b" },
        ],
      },
      { id: "t2", at: 3_500, type: "positions-swapped", firstPlayerId: "a", secondPlayerId: "b" },
      { id: "t3", at: 4_000, type: "player-moved", playerId: "a", slotId: "def-2" },
    ];

    it("round-trips the three tactical events unchanged, in order (S1)", async () => {
      for (const event of tactical) stored(await store.append(MATCH, event));
      expect(await store.list(MATCH)).toEqual(tactical.map((event, index) => ({ ...event, sequence: index + 1 })));
    });

    it("treats an identical tactical event as a retry and the same id with other slots as a duplicate (S17)", async () => {
      const [change] = tactical;
      if (change?.type !== "formation-changed") throw new Error("fixture");
      const first = stored(await store.append(MATCH, change));
      const retry = stored(await store.append(MATCH, { ...change, slots: change.slots.map((entry) => ({ ...entry })) }));
      expect(retry).toEqual(first);
      const clash = await store.append(MATCH, { ...change, slots: [{ slotId: "gk", playerId: "b" }] });
      expect(clash).toEqual({ ok: false, error: [{ field: "eventId", code: "duplicate", eventId: "t1" }] });
      expect(await store.list(MATCH)).toEqual([first]);
    });

    it("does not keep a reference to the appended event", async () => {
      const mutable = { id: "e0", at: 0, type: "lineup-set" as const, starters: ["a"], bench: [] as string[] };
      await store.append(MATCH, mutable);
      mutable.starters.push("intruder");
      expect(await store.list(MATCH)).toEqual([{ id: "e0", at: 0, type: "lineup-set", starters: ["a"], bench: [], sequence: 1 }]);
    });

    it("exposes no way to update or delete events", () => {
      for (const method of ["update", "delete", "remove", "clear", "replace"]) {
        expect(store).not.toHaveProperty(method);
      }
    });
  });
}
