import { describe, expect, it, vi } from "vitest";

import type { MatchEventStore } from "@/application/match/event-store";
import { recordOfflineEvent } from "@/application/match/record-offline-event";
import type { MatchEvent, MatchId } from "@/domain/match";
import { getFormatPreset } from "@/domain/team";
import { createInMemoryEventStore } from "@/infrastructure/memory/in-memory-event-store";

const MATCH = "match-1" as MatchId;
const F7 = getFormatPreset("F7");

const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a", "b"], bench: ["c"] };
const start: MatchEvent = { id: "s1", at: 10, type: "period-started" };
const goal: MatchEvent = { id: "g1", at: 500, type: "goal-scored", scorer: "a" };

function setup(seed: readonly MatchEvent[] = []) {
  const store = createInMemoryEventStore();
  const append = vi.spyOn(store, "append");
  const ready = (async () => {
    for (const event of seed) await store.append(MATCH, event);
    append.mockClear();
  })();
  return { store, append, ready };
}

describe("recordOfflineEvent", () => {
  it("parses, validates and stores a valid event with its sequence", async () => {
    const { store, ready } = setup();
    await ready;
    expect(await recordOfflineEvent(store, MATCH, F7, lineup)).toEqual({ ok: true, value: { ...lineup, sequence: 1 } });
    expect(await recordOfflineEvent(store, MATCH, F7, start)).toEqual({ ok: true, value: { ...start, sequence: 2 } });
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects a malformed event as invalid and stores nothing (LC2)", async () => {
    const { store, append, ready } = setup([lineup]);
    await ready;
    const result = await recordOfflineEvent(store, MATCH, F7, { id: "x", at: "soon", type: "period-started" });
    expect(result).toMatchObject({ ok: false, error: { kind: "invalid" } });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(1);
  });

  it("rejects an event of a type the console never records and stores nothing (LC2)", async () => {
    const { store, append, ready } = setup([lineup, start]);
    await ready;
    const result = await recordOfflineEvent(store, MATCH, F7, { id: "b", at: 20, type: "bench-player-added", playerId: "z" });
    expect(result).toEqual({ ok: false, error: { kind: "event-not-allowed" } });
    expect(append).not.toHaveBeenCalled();
  });

  it("rejects a lineup after kickoff as match-started", async () => {
    const { store, ready } = setup([lineup, start]);
    await ready;
    const result = await recordOfflineEvent(store, MATCH, F7, { ...lineup, id: "l2" });
    expect(result).toEqual({ ok: false, error: { kind: "match-started" } });
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects a void that is not an allowed undo as undo-not-allowed", async () => {
    const { store, ready } = setup([lineup, start]);
    await ready;
    const result = await recordOfflineEvent(store, MATCH, F7, { id: "v", at: 30, type: "void", targetId: "s1" });
    expect(result).toEqual({ ok: false, error: { kind: "undo-not-allowed" } });
  });

  it("maps a domain append-time rejection to invalid and stores nothing (LC2)", async () => {
    const { store, append, ready } = setup([lineup, start]);
    await ready;
    const result = await recordOfflineEvent(store, MATCH, F7, { id: "sw", at: 40, type: "positions-swapped", firstPlayerId: "a", secondPlayerId: "a" });
    expect(result).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "playerId", code: "duplicate", eventId: "sw" }] } });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("answers an identical retry with the stored record and stores nothing again (S4.18)", async () => {
    const { store, append, ready } = setup([lineup, start]);
    await ready;
    const first = await recordOfflineEvent(store, MATCH, F7, goal);
    expect(first).toMatchObject({ ok: true, value: { id: "g1", sequence: 3 } });
    append.mockClear();

    const retry = await recordOfflineEvent(store, MATCH, F7, { ...goal });
    expect(retry).toEqual(first);
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(3);
  });

  it("answers a retry even when the event would no longer be allowed now", async () => {
    const { store, ready } = setup([lineup, start]);
    await ready;
    const retried = await recordOfflineEvent(store, MATCH, F7, start);
    expect(retried).toEqual({ ok: true, value: { ...start, sequence: 2 } });
  });

  it("does not let D-10 warnings block: a substitution of a player not on the field is stored (R4.10)", async () => {
    const { store, ready } = setup([lineup, start]);
    await ready;
    const sub: MatchEvent = { id: "sub1", at: 100, type: "substitution", outPlayerId: "c", inPlayerId: "zz" };
    const result = await recordOfflineEvent(store, MATCH, F7, sub);
    expect(result).toEqual({ ok: true, value: { ...sub, sequence: 3 } });
  });

  it("reports the same id with other content as invalid", async () => {
    const { store, ready } = setup([lineup, start]);
    await ready;
    const clash = await recordOfflineEvent(store, MATCH, F7, { id: "s1", at: 99, type: "clock-paused" });
    expect(clash).toMatchObject({ ok: false, error: { kind: "invalid", issues: [{ field: "eventId", code: "duplicate" }] } });
  });

  it("lets a storage failure propagate so the caller can offer a retry", async () => {
    const broken: MatchEventStore = {
      list: async () => {
        throw new Error("quota");
      },
      append: async () => {
        throw new Error("quota");
      },
    };
    await expect(recordOfflineEvent(broken, MATCH, F7, lineup)).rejects.toThrow("quota");
  });
});
