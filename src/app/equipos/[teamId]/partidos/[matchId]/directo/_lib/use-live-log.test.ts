import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { useLiveLog } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-live-log";
import type { LocalEventLog } from "@/application/match/local-log";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { RecordedEvent } from "@/domain/match";

const local = vi.hoisted(() => ({
  open: vi.fn<() => Promise<{ log: LocalEventLog; durable: boolean }>>(),
}));
vi.mock("@/app/_local-store/local-event-log", () => ({ openLocalEventLog: () => local.open() }));

const MATCH = "m1";
const FORMAT = {
  playersOnField: 2,
  periods: 2,
  periodMinutes: 20,
  substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" as const } },
};

const base: RecordedEvent[] = [{ id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: ["b"], sequence: 1 }];

let store: LocalEventLog;

beforeEach(() => {
  store = createVolatileLocalEventLog();
  local.open.mockReset().mockImplementation(async () => ({ log: store, durable: true }));
});

function setup(initialLog: readonly RecordedEvent[] = base, onRecorded?: () => void) {
  let n = 0;
  return renderHook(() =>
    useLiveLog({ matchId: MATCH, format: FORMAT, initialLog, newId: () => `e${++n}`, clock: () => 1_000 * n, onRecorded }),
  );
}

async function ready(result: { current: ReturnType<typeof useLiveLog> }) {
  await waitFor(() => expect(result.current.ready).toBe(true));
}

describe("useLiveLog seeding (LC3)", () => {
  test("seeds an empty device log with the server events and shows them (LC4)", async () => {
    const { result } = setup();
    await ready(result);
    expect(await store.list(MATCH)).toEqual(base);
    expect(result.current.log).toEqual(base);
    expect(result.current.pending).toBe(0);
    expect(result.current.failure).toBeNull();
  });

  test("shows the server events at once, before the device log is open", () => {
    local.open.mockReturnValue(new Promise(() => undefined));
    const { result } = setup();
    expect(result.current.log).toEqual(base);
    expect(result.current.ready).toBe(false);
  });

  test("keeps a device log with unsaved events and ignores a stale server snapshot (LC5)", async () => {
    await store.append(MATCH, { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: ["b"] });
    await store.append(MATCH, { id: "k", at: 500, type: "period-started" });

    const { result } = setup(base);
    await ready(result);

    expect(result.current.log.map((event) => event.id)).toEqual(["l", "k"]);
    expect(await store.list(MATCH)).toHaveLength(2);
  });

  test("takes server events newer than a log that only holds copies of the server's own (PD1)", async () => {
    const first = setup(base);
    await ready(first.result);
    first.unmount();

    const relineup: RecordedEvent = { id: "l2", at: 5, type: "lineup-set", starters: ["a", "b"], bench: [], sequence: 2 };
    const { result } = setup([...base, relineup]);
    await ready(result);

    expect(result.current.log).toEqual([...base, relineup]);
    expect(await store.list(MATCH)).toEqual([...base, relineup]);
  });

  test("does not seed twice when the effect runs again", async () => {
    const first = setup();
    await ready(first.result);
    first.unmount();
    const second = setup();
    await ready(second.result);
    expect(await store.list(MATCH)).toEqual(base);
  });

  test("exposes that the device cannot save when only memory is available (PD2)", async () => {
    local.open.mockResolvedValue({ log: store, durable: false });
    const { result } = setup();
    await ready(result);
    expect(result.current.durable).toBe(false);
  });

  test("reports a durable device as such", async () => {
    const { result } = setup();
    await ready(result);
    expect(result.current.durable).toBe(true);
  });
});

describe("useLiveLog recording", () => {
  test("records an event with an id and an instant made at tap time, in the device log and without the network (LC1)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { result } = setup();
    await ready(result);

    await act(async () => result.current.record({ type: "period-started" }));

    expect(await store.list(MATCH)).toEqual([...base, { id: "e1", at: 1_000, type: "period-started", sequence: 2 }]);
    expect(result.current.log.at(-1)).toMatchObject({ id: "e1", type: "period-started", sequence: 2 });
    expect(result.current.pending).toBe(0);
    expect(result.current.failure).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  test("keeps tap order: several taps become stored events in that order", async () => {
    const { result } = setup();
    await ready(result);

    await act(async () => {
      result.current.record({ type: "period-started" });
      result.current.record({ type: "clock-paused" });
      result.current.record({ type: "clock-resumed" });
    });

    await waitFor(() => expect(result.current.pending).toBe(0));
    expect((await store.list(MATCH)).map((event) => event.type)).toEqual(["lineup-set", "period-started", "clock-paused", "clock-resumed"]);
    expect(result.current.log.map((event) => event.sequence)).toEqual([1, 2, 3, 4]);
  });

  test("a tap made before the device log is ready waits in the queue, is shown at once and is stored afterwards", async () => {
    let release!: (opened: { log: LocalEventLog; durable: boolean }) => void;
    local.open.mockReturnValue(new Promise((resolve) => (release = resolve)));
    const { result } = setup();

    act(() => result.current.record({ type: "period-started" }));
    expect(result.current.pending).toBe(1);
    expect(result.current.log.at(-1)).toMatchObject({ id: "e1", type: "period-started", sequence: 2 });

    await act(async () => release({ log: store, durable: true }));
    await waitFor(() => expect(result.current.pending).toBe(0));
    expect(await store.list(MATCH)).toEqual([...base, { id: "e1", at: 1_000, type: "period-started", sequence: 2 }]);
  });

  test("an event is never shown twice", async () => {
    const { result } = setup();
    await ready(result);
    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.log.filter((event) => event.id === "e1")).toHaveLength(1);
  });
});

describe("useLiveLog failures (R4.17)", () => {
  test("a refused event stores nothing, shows its message as not retryable and can be discarded (LC2)", async () => {
    const { result } = setup();
    await ready(result);

    await act(async () => result.current.record({ type: "bench-player-added", playerId: "z" }));
    expect(result.current.failure).toEqual({ message: "Esa acción no se puede registrar en el partido en directo.", retryable: false });
    expect(await store.list(MATCH)).toEqual(base);
    expect(result.current.pending).toBe(1);

    act(() => result.current.discard());
    expect(result.current.failure).toBeNull();
    expect(result.current.pending).toBe(0);
    expect(result.current.log).toEqual(base);
  });

  test("a rule of the match refuses the event with the message of its code", async () => {
    const { result } = setup();
    await ready(result);
    await act(async () => result.current.record({ type: "period-started" }));
    await act(async () => result.current.record({ type: "lineup-set", starters: ["a"], bench: [] }));
    expect(result.current.failure).toEqual({ message: "El partido ya ha empezado: la convocatoria y los invitados no se pueden cambiar.", retryable: false });
  });

  test("retrying after a failed write stores exactly one event and never shows false success", async () => {
    let fail = true;
    const inner = createVolatileLocalEventLog();
    store = {
      ...inner,
      list: (matchId) => inner.list(matchId),
      adopt: (matchId, plan) => inner.adopt(matchId, plan),
      append: async (matchId, event) => {
        if (fail) throw new Error("quota");
        return inner.append(matchId, event);
      },
    };
    const { result } = setup();
    await ready(result);

    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.failure).toEqual({ message: "No se ha podido guardar. Inténtalo de nuevo.", retryable: true });
    expect(result.current.pending).toBe(1);
    expect(result.current.log.at(-1)).toMatchObject({ id: "e1", type: "clock-paused" });
    expect((await inner.list(MATCH)).map((event) => event.id)).toEqual(["l"]);

    fail = false;
    await act(async () => result.current.retry());
    expect(result.current.failure).toBeNull();
    expect(result.current.pending).toBe(0);
    expect((await inner.list(MATCH)).filter((event) => event.id === "e1")).toHaveLength(1);
  });

  test("a device log that cannot be seeded shows a retry, and retrying opens it and records the waiting tap", async () => {
    const inner = createVolatileLocalEventLog();
    let broken = true;
    store = {
      ...inner,
      list: (matchId) => inner.list(matchId),
      append: (matchId, event) => inner.append(matchId, event),
      adopt: async (matchId, plan) => {
        if (broken) throw new Error("blocked");
        return inner.adopt(matchId, plan);
      },
    };
    const { result } = setup();
    await waitFor(() => expect(result.current.failure).toEqual({ message: "No se ha podido guardar. Inténtalo de nuevo.", retryable: true }));
    expect(result.current.ready).toBe(false);

    broken = false;
    await act(async () => result.current.retry());
    await ready(result);
    expect(result.current.failure).toBeNull();
    expect(await inner.list(MATCH)).toEqual(base);
  });

  test("while a failure is shown nothing new is recorded", async () => {
    const { result } = setup();
    await ready(result);
    await act(async () => result.current.record({ type: "bench-player-removed", playerId: "z" }));
    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.pending).toBe(1);
    expect(await store.list(MATCH)).toEqual(base);
  });
});

describe("useLiveLog with the sync (ES-8, LES-11, MRC-5)", () => {
  test("hands out the device log once it is open", async () => {
    const { result } = setup();
    expect(result.current.store).toBeNull();
    await ready(result);
    expect(result.current.store).toBe(store);
  });

  test("shows what a sync run changed in the device log after a refresh (S19)", async () => {
    const { result } = setup();
    await ready(result);
    await store.append(MATCH, { id: "p", at: 9, type: "clock-paused" });
    await store.markSynced(MATCH, [{ eventId: "p", sequence: 3 }], [{ id: "x", at: 5, type: "clock-resumed", sequence: 2 }, { id: "p", at: 9, type: "clock-paused", sequence: 3 }], 1);
    await act(async () => result.current.refresh());
    expect(result.current.log.map((event) => [event.id, event.sequence])).toEqual([
      ["l", 1],
      ["x", 2],
      ["p", 3],
    ]);
  });

  test("keeps orphaned rows out of the projected log (S45.1)", async () => {
    const { result } = setup();
    await ready(result);
    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.log.map((event) => event.id)).toEqual(["l", "e1"]);
    await store.orphanPending(MATCH, 1, 10);
    await act(async () => result.current.refresh());
    expect(result.current.log.map((event) => event.id)).toEqual(["l"]);
    expect(await store.orphanCount(MATCH)).toBe(1);
  });

  test("adopts the server log normally once nothing is pending, as after a re-claim (S45.2, LES-11)", async () => {
    const { result } = setup();
    await ready(result);
    await act(async () => result.current.record({ type: "clock-paused" }));
    await store.orphanPending(MATCH, 1, 10);
    const server: RecordedEvent[] = [...base, { id: "b1", at: 7, type: "clock-paused", sequence: 2 }];
    await act(async () => result.current.adoptServerLog(server));
    expect(result.current.log).toEqual(server);
    expect((await store.listOrphans(MATCH)).map((orphan) => orphan.eventId)).toEqual(["e1"]);
  });

  test("does not adopt the server log over rows still pending (S65)", async () => {
    const { result } = setup();
    await ready(result);
    await act(async () => result.current.record({ type: "clock-paused" }));
    await act(async () => result.current.adoptServerLog([...base, { id: "b1", at: 7, type: "clock-paused", sequence: 2 }]));
    expect(result.current.log.map((event) => event.id)).toEqual(["l", "e1"]);
  });

  test("tells the sync about every stored event without waiting for it (S12, S71)", async () => {
    const onRecorded = vi.fn();
    const { result } = setup(base, onRecorded);
    await ready(result);
    await act(async () => result.current.record({ type: "clock-paused" }));
    await act(async () => result.current.record({ type: "clock-resumed" }));
    expect(onRecorded).toHaveBeenCalledTimes(2);
  });

  test("a failing sync notification never fails the recording (R4.17)", async () => {
    const { result } = setup(base, () => {
      throw new Error("sync down");
    });
    await ready(result);
    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.failure).toBeNull();
    expect((await store.list(MATCH)).map((event) => event.id)).toEqual(["l", "e1"]);
  });
});

describe("useLiveLog with a server log that arrives later (router refresh after a claim)", () => {
  const newer: RecordedEvent[] = [...base, { id: "b1", at: 7, type: "clock-paused", sequence: 2 }];

  function setupWithProps() {
    return renderHook(({ server }: { server: readonly RecordedEvent[] }) => useLiveLog({ matchId: MATCH, format: FORMAT, initialLog: server }), {
      initialProps: { server: base as readonly RecordedEvent[] },
    });
  }

  test("adopts the events of a newer server log once the device holds nothing pending", async () => {
    const { result, rerender } = setupWithProps();
    await ready(result);
    rerender({ server: newer });
    await waitFor(() => expect(result.current.log).toEqual(newer));
    expect(await store.list(MATCH)).toEqual(newer);
  });

  test("never overrides rows still pending on the device (S65)", async () => {
    const { result, rerender } = setupWithProps();
    await ready(result);
    await act(async () => result.current.record({ type: "clock-resumed" }));
    rerender({ server: newer });
    await act(async () => undefined);
    expect(result.current.log.map((event) => event.type)).toEqual(["lineup-set", "clock-resumed"]);
    expect(await store.list(MATCH)).not.toContainEqual(expect.objectContaining({ id: "b1" }));
  });

  test("does nothing when the same server log is handed again", async () => {
    const { result, rerender } = setupWithProps();
    await ready(result);
    const adopt = vi.spyOn(store, "adopt");
    rerender({ server: base });
    await act(async () => undefined);
    expect(adopt).not.toHaveBeenCalled();
  });
});
