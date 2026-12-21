import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  BACKOFF_CAP_MS,
  backoffDelayMs,
  createSyncEngine,
  type SyncEngine,
  type SyncEngineState,
  type SyncTimers,
} from "./sync-engine";
import type { SyncResult } from "./sync-pending-events";

/** Timers the test fires by hand, so backoff is deterministic and nothing waits in real time. */
function fakeTimers() {
  const pending = new Map<number, { fn: () => void; ms: number }>();
  let next = 1;
  const timers: SyncTimers = {
    set: (fn, ms) => {
      const handle = next++;
      pending.set(handle, { fn, ms });
      return handle;
    },
    clear: (handle) => {
      pending.delete(handle as number);
    },
  };
  return {
    timers,
    /** The delays of the timers waiting to fire. */
    delays: () => [...pending.values()].map((timer) => timer.ms),
    fire: () => {
      const [handle, timer] = [...pending.entries()][0] ?? [];
      if (handle === undefined || timer === undefined) throw new Error("no timer is waiting");
      pending.delete(handle);
      timer.fn();
    },
  };
}

const SYNCED: SyncResult = { kind: "synced", pushed: 1, released: false };
const TRANSIENT: SyncResult = { kind: "transient", reason: "unavailable", releaseOwed: false };
const STALLED: SyncResult = { kind: "stalled", eventId: "e3", reason: "invalid", message: "No se puede subir" };

let clock: ReturnType<typeof fakeTimers>;
let online: boolean;
let results: SyncResult[];
let run: ReturnType<typeof vi.fn<(options: { releaseOwed: boolean }) => Promise<SyncResult>>>;
let engine: SyncEngine;
let seen: SyncEngineState[];

function build(): SyncEngine {
  const created = createSyncEngine({
    run: (options) => run(options),
    isOnline: () => online,
    timers: clock.timers,
  });
  seen = [];
  created.subscribe((state) => seen.push(state));
  return created;
}

beforeEach(() => {
  clock = fakeTimers();
  online = true;
  results = [];
  run = vi.fn(async () => results.shift() ?? SYNCED);
  engine = build();
});

describe("backoffDelayMs (ES-6, S15)", () => {
  it("doubles from 2 seconds and stops at the cap", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(backoffDelayMs)).toEqual([2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000]);
    expect(BACKOFF_CAP_MS).toBe(60_000);
  });
});

describe("serial runs with a dirty flag (ES-5, S10-S14)", () => {
  it("runs once on a trigger and goes back to idle", async () => {
    engine.kick();
    expect(engine.state()).toEqual({ kind: "pushing" });
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith({ releaseOwed: false });
    expect(engine.state()).toEqual({ kind: "idle" });
    expect(seen.map((state) => state.kind)).toEqual(["pushing", "idle"]);
  });

  it("answers any number of triggers during a run with exactly one follow-up run", async () => {
    let release: (result: SyncResult) => void = () => undefined;
    run.mockImplementationOnce(() => new Promise<SyncResult>((resolve) => (release = resolve)));
    engine.kick();
    engine.kick();
    engine.kick();
    engine.kick();
    expect(run).toHaveBeenCalledTimes(1);
    release(SYNCED);
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("makes no follow-up when nothing triggered during the run", async () => {
    engine.kick();
    await engine.whenIdle();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("makes no request while the browser is offline and shows offline", async () => {
    online = false;
    engine.kick();
    await engine.whenIdle();
    expect(run).not.toHaveBeenCalled();
    expect(engine.state()).toEqual({ kind: "offline" });
  });

  it("runs as soon as the connection returns", async () => {
    online = false;
    engine.kick();
    online = true;
    engine.online();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(1);
    expect(engine.state()).toEqual({ kind: "idle" });
  });

  it("stays idle when a run finds nothing to do or no claim", async () => {
    results.push({ kind: "idle" }, { kind: "no-claim" });
    engine.kick();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "idle" });
    engine.kick();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "idle" });
    expect(clock.delays()).toEqual([]);
  });

  it("reports every finished run to the listener with its result", async () => {
    const settled: SyncResult[] = [];
    const listening = createSyncEngine({ run: (options) => run(options), isOnline: () => true, timers: clock.timers, onSettled: (result) => settled.push(result) });
    results.push(SYNCED, TRANSIENT);
    listening.kick();
    await listening.whenIdle();
    listening.kick();
    await listening.whenIdle();
    expect(settled).toEqual([SYNCED, TRANSIENT]);
  });
});

describe("backoff (ES-6, S15, S16)", () => {
  it("retries after 2, 4, 8 seconds and keeps counting", async () => {
    results.push(TRANSIENT, TRANSIENT, TRANSIENT);
    engine.kick();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "backoff", attempt: 1 });
    expect(clock.delays()).toEqual([2_000]);
    clock.fire();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "backoff", attempt: 2 });
    expect(clock.delays()).toEqual([4_000]);
    clock.fire();
    await engine.whenIdle();
    expect(clock.delays()).toEqual([8_000]);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("caps the delay at 60 seconds", async () => {
    results.push(...Array.from({ length: 8 }, () => TRANSIENT));
    engine.kick();
    await engine.whenIdle();
    for (let i = 0; i < 7; i++) {
      clock.fire();
      await engine.whenIdle();
    }
    expect(clock.delays()).toEqual([60_000]);
  });

  it("resets after a success: the next failure waits 2 seconds again (S16)", async () => {
    results.push(TRANSIENT, TRANSIENT, SYNCED, TRANSIENT);
    engine.kick();
    await engine.whenIdle();
    clock.fire();
    await engine.whenIdle();
    clock.fire();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "idle" });
    engine.kick();
    await engine.whenIdle();
    expect(clock.delays()).toEqual([2_000]);
  });

  it("lets the other triggers wait for the timer instead of hammering the server", async () => {
    results.push(TRANSIENT);
    engine.kick();
    await engine.whenIdle();
    engine.kick();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(1);
    expect(clock.delays()).toEqual([2_000]);
  });

  it("resets and runs at once when the connection returns (S11)", async () => {
    results.push(TRANSIENT, TRANSIENT, TRANSIENT);
    engine.kick();
    await engine.whenIdle();
    clock.fire();
    await engine.whenIdle();
    expect(clock.delays()).toEqual([4_000]);
    engine.online();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(3);
    expect(clock.delays()).toEqual([2_000]);
    expect(engine.state()).toEqual({ kind: "backoff", attempt: 1 });
  });

  it("treats a run that throws like a transient failure", async () => {
    run.mockRejectedValueOnce(new Error("boom"));
    engine.kick();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "backoff", attempt: 1 });
    expect(clock.delays()).toEqual([2_000]);
  });

  it("carries an owed release into the next run until it succeeds", async () => {
    results.push({ kind: "transient", reason: "unavailable", releaseOwed: true }, SYNCED, SYNCED);
    engine.kick();
    await engine.whenIdle();
    clock.fire();
    await engine.whenIdle();
    expect(run.mock.calls.map(([options]) => options.releaseOwed)).toEqual([false, true]);
    engine.kick();
    await engine.whenIdle();
    expect(run.mock.calls.map(([options]) => options.releaseOwed)).toEqual([false, true, false]);
  });
});

describe("session expired (S9.3)", () => {
  it("shows session-expired, keeps retrying on the backoff and recovers on success", async () => {
    results.push({ kind: "transient", reason: "session-expired", releaseOwed: false }, SYNCED);
    engine.kick();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "session-expired", attempt: 1 });
    expect(clock.delays()).toEqual([2_000]);
    clock.fire();
    await engine.whenIdle();
    expect(engine.state()).toEqual({ kind: "idle" });
  });
});

describe("stall by permanent rejection (ES-4, S9.1, S9.4)", () => {
  beforeEach(async () => {
    results.push(STALLED);
    engine.kick();
    await engine.whenIdle();
  });

  it("names the event and the reason, and starts no timer", () => {
    expect(engine.state()).toEqual({ kind: "stalled", eventId: "e3", reason: "invalid", message: "No se puede subir" });
    expect(clock.delays()).toEqual([]);
  });

  it("ignores every automatic trigger", async () => {
    engine.kick();
    engine.online();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(1);
    expect(engine.state().kind).toBe("stalled");
  });

  it("runs again only on an explicit retry, and leaves the stall when it works", async () => {
    engine.retry();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(2);
    expect(engine.state()).toEqual({ kind: "idle" });
  });

  it("stays stalled when the retry is rejected again", async () => {
    results.push(STALLED);
    engine.retry();
    await engine.whenIdle();
    expect(engine.state().kind).toBe("stalled");
  });
});

describe("claim lost (S45, S48, S70.2)", () => {
  beforeEach(async () => {
    results.push({ kind: "claim-lost", orphaned: true });
    engine.kick();
    await engine.whenIdle();
  });

  it("shows claim-lost, with no timer", () => {
    expect(engine.state()).toEqual({ kind: "claim-lost" });
    expect(clock.delays()).toEqual([]);
  });

  it("offers no retry and ignores every trigger", async () => {
    engine.retry();
    engine.kick();
    engine.online();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(1);
    expect(engine.state()).toEqual({ kind: "claim-lost" });
  });

  it("starts fresh when a new claim is granted", async () => {
    engine.claimChanged();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(2);
    expect(engine.state()).toEqual({ kind: "idle" });
  });
});

describe("dispose", () => {
  it("cancels a waiting backoff and makes every later trigger a no-op", async () => {
    results.push(TRANSIENT);
    engine.kick();
    await engine.whenIdle();
    engine.dispose();
    expect(clock.delays()).toEqual([]);
    engine.kick();
    engine.online();
    await engine.whenIdle();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
