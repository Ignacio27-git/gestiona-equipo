import { describe, expect, it } from "vitest";

import type { RecordedEvent } from "@/domain/match";

import { planSeed, type LocalRecord } from "./local-log";

const lineup = (sequence: number, id = `l${sequence}`): RecordedEvent => ({ id, at: 0, type: "lineup-set", starters: ["a"], bench: ["b"], sequence });
const start = (sequence: number, id = `s${sequence}`): RecordedEvent => ({ id, at: 1_000, type: "period-started", sequence });
const local = (event: RecordedEvent, syncState: LocalRecord["syncState"]): LocalRecord => ({ ...event, syncState });

describe("planSeed", () => {
  it("seeds an empty local log with every server event (LC4)", () => {
    const server = [lineup(1), start(2)];
    expect(planSeed([], server)).toEqual(server);
  });

  it("adopts nothing when the server has nothing to offer", () => {
    expect(planSeed([], [])).toEqual([]);
  });

  it("lets a local log with pending events win over a stale server snapshot (LC5)", () => {
    const pending = [local(lineup(1), "pending"), local(start(2), "pending")];
    expect(planSeed(pending, [lineup(1), start(2), start(3, "later")])).toEqual([]);
  });

  it("lets local win when any single row is still pending, even if the rest is synced (PD1 remaining gap)", () => {
    const mixed = [local(lineup(1), "synced"), local(start(2), "pending")];
    expect(planSeed(mixed, [lineup(1), start(2), start(3, "later")])).toEqual([]);
  });

  it("adopts only the server events after the last local sequence when every local row is synced (PD1)", () => {
    const synced = [local(lineup(1), "synced")];
    const server = [lineup(1), lineup(2, "relineup"), start(3)];
    expect(planSeed(synced, server)).toEqual([lineup(2, "relineup"), start(3)]);
  });

  it("adopts nothing when the synced local log is already up to date", () => {
    const synced = [local(lineup(1), "synced"), local(start(2), "synced")];
    expect(planSeed(synced, [lineup(1), start(2)])).toEqual([]);
  });

  it("never adopts an event whose id is already stored locally", () => {
    const synced = [local(lineup(1), "synced")];
    expect(planSeed(synced, [lineup(5, "l1"), start(6)])).toEqual([start(6)]);
  });

  it("returns the adopted events in sequence order", () => {
    const synced = [local(lineup(1), "synced")];
    expect(planSeed(synced, [start(3), start(2)]).map((event) => event.sequence)).toEqual([2, 3]);
  });
});
