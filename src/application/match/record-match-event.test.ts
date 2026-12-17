import { describe, expect, it, vi } from "vitest";
import type { MatchEventStore } from "@/application/match/event-store";
import { recordMatchEvent } from "@/application/match/record-match-event";
import type { MatchEvent } from "@/domain/match";
import type { MatchId } from "@/domain/match";
import { getFormatPreset } from "@/domain/team";
import { createInMemoryEventStore } from "@/infrastructure/memory/in-memory-event-store";

const MATCH = "match-1" as MatchId;
const F7 = getFormatPreset("F7");

const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: ["b"] };
const start: MatchEvent = { id: "s1", at: 10, type: "period-started" };
const end: MatchEvent = { id: "pe1", at: 20, type: "period-ended" };
const benchAdd: MatchEvent = { id: "add", at: 15, type: "bench-player-added", playerId: "z" };

function setup() {
  const store = createInMemoryEventStore();
  const append = vi.spyOn(store, "append");
  return { store, append };
}

async function seed(store: MatchEventStore, events: readonly MatchEvent[]): Promise<void> {
  for (const event of events) await store.append(MATCH, event);
}

describe("recordMatchEvent", () => {
  it("stores a valid event and returns it with its sequence", async () => {
    const { store } = setup();
    const result = await recordMatchEvent(store, MATCH, lineup, F7);
    expect(result).toEqual({ ok: true, value: { ...lineup, sequence: 1 } });
    const second = await recordMatchEvent(store, MATCH, start, F7);
    expect(second).toEqual({ ok: true, value: { ...start, sequence: 2 } });
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects a void of an unknown id and stores nothing", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 30, type: "void", targetId: "nope" }, F7);
    expect(result).toEqual({ ok: false, error: [{ field: "targetId", code: "unknown-event", eventId: "nope" }] });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects a void of a bench change as not voidable", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start, benchAdd]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 30, type: "void", targetId: "add" }, F7);
    expect(result).toEqual({ ok: false, error: [{ field: "targetId", code: "not-voidable", eventId: "add" }] });
    expect(append).not.toHaveBeenCalled();
  });

  it("rejects a lineup once the period has started", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { ...lineup, id: "l2", at: 50 }, F7);
    expect(result.ok).toBe(false);
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects an empty id, a clashing id and a non-integer instant", async () => {
    const { store, append } = setup();
    await seed(store, [start]);
    append.mockClear();
    const empty = await recordMatchEvent(store, MATCH, { id: "", at: 20, type: "clock-paused" }, F7);
    const clash = await recordMatchEvent(store, MATCH, { id: "s1", at: 99, type: "clock-paused" }, F7);
    const fraction = await recordMatchEvent(store, MATCH, { id: "p", at: 20.5, type: "clock-paused" }, F7);
    expect(empty).toEqual({ ok: false, error: [{ field: "eventId", code: "required" }] });
    expect(clash).toEqual({ ok: false, error: [{ field: "eventId", code: "duplicate", eventId: "s1" }] });
    expect(fraction).toEqual({ ok: false, error: [{ field: "at", code: "not-integer", eventId: "p" }] });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toEqual([{ ...start, sequence: 1 }]);
  });

  it("treats an exact retry as success without storing twice", async () => {
    const { store, append } = setup();
    const first = await recordMatchEvent(store, MATCH, start, F7);
    append.mockClear();
    const retry = await recordMatchEvent(store, MATCH, { ...start }, F7);
    expect(retry).toEqual(first);
    expect(retry).toEqual({ ok: true, value: { ...start, sequence: 1 } });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(1);
  });

  it("rejects undoing a period end after the next period started", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start, end, { id: "s2", at: 40, type: "period-started" }]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 50, type: "void", targetId: "pe1" }, F7);
    expect(result).toEqual({ ok: false, error: [{ field: "targetId", code: "next-period-started", eventId: "pe1" }] });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(4);
  });

  it("accepts undoing a period end while no later period has started", async () => {
    const { store } = setup();
    await seed(store, [lineup, start, end]);
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 25, type: "void", targetId: "pe1" }, F7);
    expect(result).toEqual({ ok: true, value: { id: "v", at: 25, type: "void", targetId: "pe1", sequence: 4 } });
  });

  it("returns the store's duplicate error if a race stored the id first", async () => {
    const { store } = setup();
    const racing: MatchEventStore = {
      list: async () => [],
      append: store.append,
    };
    await store.append(MATCH, start);
    const result = await recordMatchEvent(racing, MATCH, { id: "s1", at: 99, type: "clock-paused" }, F7);
    expect(result).toEqual({ ok: false, error: [{ field: "eventId", code: "duplicate", eventId: "s1" }] });
  });

  it("does not store a goal before the match has started", async () => {
    const { store, append } = setup();
    await seed(store, [lineup]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { id: "g", at: 5, type: "goal-scored", scorer: "a" }, F7);
    expect(result).toEqual({ ok: false, error: [{ field: "at", code: "match-not-started", eventId: "g" }] });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(1);
  });

  it("stores a goal after the start and treats a retry with reordered minute keys as the same event", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start]);
    append.mockClear();
    const goal: MatchEvent = { id: "g", at: 15, type: "goal-scored", scorer: "a", minute: { period: 1, minute: 3 } };
    const first = await recordMatchEvent(store, MATCH, goal, F7);
    expect(first).toEqual({ ok: true, value: { ...goal, sequence: 3 } });
    const retry = JSON.parse('{"minute":{"minute":3,"period":1},"scorer":"a","type":"goal-scored","at":15,"id":"g"}') as MatchEvent;
    const second = await recordMatchEvent(store, MATCH, retry, F7);
    expect(second).toEqual({ ok: true, value: { ...goal, sequence: 3 } });
    expect(append).toHaveBeenCalledTimes(1);
    expect(await store.list(MATCH)).toHaveLength(3);
  });

  it("passes the frozen format to checkAppend: more starters than players on the field are rejected and not stored", async () => {
    const { store } = setup();
    const eight = { id: "big", at: 0, type: "lineup-set" as const, starters: ["a", "b", "c", "d", "e", "f", "g", "h"], bench: [] };
    const result = await recordMatchEvent(store, MATCH, eight, F7);
    expect(result).toEqual({ ok: false, error: [{ field: "starters", code: "out-of-range", max: 7, eventId: "big" }] });
    expect(await store.list(MATCH)).toEqual([]);
  });
});
