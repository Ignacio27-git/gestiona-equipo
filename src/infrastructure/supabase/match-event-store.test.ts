import { describe, expect, it } from "vitest";

import { MalformedEventLogError } from "@/application/match/event-store";
import { RecordingClaimLostError } from "@/application/match/recording-claim";
import type { MatchEvent } from "@/domain/match";
import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";

const MATCH = "10000000-0000-4000-8000-000000000001";
const start: MatchEvent = { id: "e1", at: 1_000, type: "period-started" };
const lineup: MatchEvent = { id: "e0", at: 0, type: "lineup-set", starters: ["a", "b"], bench: ["c"] };

function store(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { events: createMatchEventStore(fake.client), calls: fake.calls };
}

const stored = (sequence: number, event: MatchEvent): Reply => ({ data: { sequence, event }, error: null });

describe("createMatchEventStore.append", () => {
  it("calls the append RPC with the match and the event, and maps the reply to a recorded event", async () => {
    const { events, calls } = store(() => stored(1, start));

    expect(await events.append(MATCH, start)).toEqual({ ok: true, value: { ...start, sequence: 1 } });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.root).toEqual(["rpc", "append_match_event", { p_match_id: MATCH, p_event: start }]);
  });

  it("keeps every field of a richer event, such as a lineup", async () => {
    const { events } = store(() => stored(4, lineup));

    expect(await events.append(MATCH, lineup)).toEqual({ ok: true, value: { ...lineup, sequence: 4 } });
  });

  it("treats a stored row with the same content as an idempotent success, whatever its key order", async () => {
    const reordered = { type: "period-started", at: 1_000, id: "e1" } as MatchEvent;
    const { events } = store(() => stored(7, reordered));

    expect(await events.append(MATCH, start)).toEqual({ ok: true, value: { ...start, sequence: 7 } });
  });

  it("maps a stored row with other content to a duplicate error value, not an exception", async () => {
    const { events } = store(() => stored(1, start));

    expect(await events.append(MATCH, { id: "e1", at: 9_999, type: "clock-paused" })).toEqual({
      ok: false,
      error: [{ field: "eventId", code: "duplicate", eventId: "e1" }],
    });
  });

  it("throws on an RPC error without echoing backend text", async () => {
    const { events } = store(() => ({ data: null, error: { code: "42501", message: "secret detail" } }));

    await expect(events.append(MATCH, start)).rejects.toThrow("Could not append the event");
    await expect(events.append(MATCH, start)).rejects.not.toThrow(/secret/);
  });

  it.each([
    ["no data", null],
    ["a row without a sequence", { event: start }],
    ["a zero sequence", { sequence: 0, event: start }],
    ["a row without an event", { sequence: 1 }],
    ["an event that is not an object", { sequence: 1, event: "x" }],
    ["an event without a string id", { sequence: 1, event: { at: 1, type: "period-started" } }],
    ["an event without an integer instant", { sequence: 1, event: { id: "e1", at: "1", type: "period-started" } }],
    ["an event without a type", { sequence: 1, event: { id: "e1", at: 1 } }],
  ])("throws Malformed event row on %s", async (_name, data) => {
    const { events } = store(() => ({ data, error: null }));

    await expect(events.append(MATCH, start)).rejects.toThrow("Malformed event row");
    await expect(events.append(MATCH, start)).rejects.toBeInstanceOf(MalformedEventLogError);
  });

  it("reports a fractional instant in a listed row as a malformed log, not as a generic failure", async () => {
    const { events } = store(() => ({ data: [{ sequence: 1, event: { id: "e1", at: 1.5, type: "period-started" } }], error: null }));

    await expect(events.list(MATCH)).rejects.toBeInstanceOf(MalformedEventLogError);
  });
});

describe("createMatchEventStore with a recording fence (MRC-5)", () => {
  const FENCE = { deviceId: "d0000000-0000-4000-8000-00000000000d", epoch: 3 };

  function fenced(respond: (call: RecordedCall) => Reply) {
    const fake = fakeSupabase(respond);
    return { events: createMatchEventStore(fake.client, FENCE), calls: fake.calls };
  }

  it("sends the claim token to the append RPC so the server can check it under its lock", async () => {
    const { events, calls } = fenced(() => stored(1, start));

    expect(await events.append(MATCH, start)).toEqual({ ok: true, value: { ...start, sequence: 1 } });

    expect(calls[0]?.root).toEqual([
      "rpc",
      "append_match_event",
      { p_match_id: MATCH, p_event: start, p_device_id: FENCE.deviceId, p_epoch: FENCE.epoch },
    ]);
  });

  it("maps the server's claim refusal (GE409) to RecordingClaimLostError", async () => {
    const { events } = fenced(() => ({ data: null, error: { code: "GE409", message: "secret detail" } }));

    await expect(events.append(MATCH, start)).rejects.toBeInstanceOf(RecordingClaimLostError);
  });

  it("maps GE409 without a fence too: a token-less write to a claimed match is refused", async () => {
    const { events } = store(() => ({ data: null, error: { code: "GE409" } }));

    await expect(events.append(MATCH, start)).rejects.toBeInstanceOf(RecordingClaimLostError);
  });

  it("keeps any other error a plain failure and still reads the log without a token", async () => {
    const { events, calls } = fenced(() => ({ data: [{ sequence: 1, event: start }], error: null }));

    expect(await events.list(MATCH)).toEqual([{ ...start, sequence: 1 }]);
    expect(calls[0]?.root).toEqual(["from", "match_events"]);
    await expect(fenced(() => ({ data: null, error: { code: "42501" } })).events.append(MATCH, start)).rejects.toThrow("Could not append the event");
  });
});

describe("createMatchEventStore.list", () => {
  it("reads the match's events ordered by sequence and maps them to recorded events", async () => {
    const { events, calls } = store(() => ({
      data: [
        { sequence: 1, event: lineup },
        { sequence: 2, event: start },
      ],
      error: null,
    }));

    expect(await events.list(MATCH)).toEqual([
      { ...lineup, sequence: 1 },
      { ...start, sequence: 2 },
    ]);
    expect(calls[0]?.root).toEqual(["from", "match_events"]);
    expect(calls[0]?.steps).toContainEqual(["eq", "match_id", MATCH]);
    expect(calls[0]?.steps).toContainEqual(["order", "sequence", { ascending: true }]);
  });

  it("lists nothing for a match without rows", async () => {
    const { events, calls } = store(() => ({ data: [], error: null }));

    expect(await events.list(MATCH)).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("throws on a read error and on a malformed row without echoing backend text", async () => {
    await expect(store(() => ({ data: null, error: { message: "secret" } })).events.list(MATCH)).rejects.toThrow(
      "Could not load the events",
    );
    await expect(
      store(() => ({ data: [{ sequence: 1, event: { at: 1 } }], error: null })).events.list(MATCH),
    ).rejects.toThrow("Malformed event row");
  });
});

describe("createMatchEventStore surface", () => {
  it("exposes only append and list: there is no way to update or delete events", () => {
    const { events } = store(() => ({ data: null, error: null }));

    expect(Object.keys(events).sort()).toEqual(["append", "list"]);
  });
});
