import { describe, expect, it, vi } from "vitest";
import type { MatchEventStore } from "@/application/match/event-store";
import { recordMatchEvent } from "@/application/match/record-match-event";
import type { MatchEvent } from "@/domain/match/events";
import type { MatchId } from "@/domain/player";
import { createInMemoryEventStore } from "@/infrastructure/memory/in-memory-event-store";

const MATCH = "match-1" as MatchId;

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
    const result = await recordMatchEvent(store, MATCH, lineup);
    expect(result).toEqual({ ok: true, value: { ...lineup, sequence: 1 } });
    const second = await recordMatchEvent(store, MATCH, start);
    expect(second).toEqual({ ok: true, value: { ...start, sequence: 2 } });
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects a void of an unknown id and stores nothing", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 30, type: "void", targetId: "nope" });
    expect(result).toEqual({ ok: false, error: [{ field: "targetId", code: "unknown-event", eventId: "nope" }] });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects a void of a bench change as not voidable", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start, benchAdd]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 30, type: "void", targetId: "add" });
    expect(result).toEqual({ ok: false, error: [{ field: "targetId", code: "not-voidable", eventId: "add" }] });
    expect(append).not.toHaveBeenCalled();
  });

  it("rejects a lineup once the period has started", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { ...lineup, id: "l2", at: 50 });
    expect(result.ok).toBe(false);
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  it("rejects an empty id, a clashing id and a non-integer instant", async () => {
    const { store, append } = setup();
    await seed(store, [start]);
    append.mockClear();
    const empty = await recordMatchEvent(store, MATCH, { id: "", at: 20, type: "clock-paused" });
    const clash = await recordMatchEvent(store, MATCH, { id: "s1", at: 99, type: "clock-paused" });
    const fraction = await recordMatchEvent(store, MATCH, { id: "p", at: 20.5, type: "clock-paused" });
    expect(empty).toEqual({ ok: false, error: [{ field: "eventId", code: "required" }] });
    expect(clash).toEqual({ ok: false, error: [{ field: "eventId", code: "duplicate", eventId: "s1" }] });
    expect(fraction).toEqual({ ok: false, error: [{ field: "at", code: "not-integer", eventId: "p" }] });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toEqual([{ ...start, sequence: 1 }]);
  });

  it("treats an exact retry as success without storing twice", async () => {
    const { store, append } = setup();
    const first = await recordMatchEvent(store, MATCH, start);
    append.mockClear();
    const retry = await recordMatchEvent(store, MATCH, { ...start });
    expect(retry).toEqual(first);
    expect(retry).toEqual({ ok: true, value: { ...start, sequence: 1 } });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(1);
  });

  it("rejects undoing a period end after the next period started", async () => {
    const { store, append } = setup();
    await seed(store, [lineup, start, end, { id: "s2", at: 40, type: "period-started" }]);
    append.mockClear();
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 50, type: "void", targetId: "pe1" });
    expect(result).toEqual({ ok: false, error: [{ field: "targetId", code: "next-period-started", eventId: "pe1" }] });
    expect(append).not.toHaveBeenCalled();
    expect(await store.list(MATCH)).toHaveLength(4);
  });

  it("accepts undoing a period end while no later period has started", async () => {
    const { store } = setup();
    await seed(store, [lineup, start, end]);
    const result = await recordMatchEvent(store, MATCH, { id: "v", at: 25, type: "void", targetId: "pe1" });
    expect(result).toEqual({ ok: true, value: { id: "v", at: 25, type: "void", targetId: "pe1", sequence: 4 } });
  });

  it("returns the store's duplicate error if a race stored the id first", async () => {
    const { store } = setup();
    const racing: MatchEventStore = {
      list: async () => [],
      append: store.append,
    };
    await store.append(MATCH, start);
    const result = await recordMatchEvent(racing, MATCH, { id: "s1", at: 99, type: "clock-paused" });
    expect(result).toEqual({ ok: false, error: [{ field: "eventId", code: "duplicate", eventId: "s1" }] });
  });
});
