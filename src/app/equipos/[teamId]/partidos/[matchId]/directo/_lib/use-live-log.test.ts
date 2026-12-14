import { act, renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import type { LiveActionResult } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import { useLiveLog } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-live-log";
import type { RecordedEvent } from "@/domain/match";

const base: RecordedEvent[] = [
  { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: ["b"], sequence: 1 },
];

type Sent = { teamId: unknown; matchId: unknown; event: { id: string; at: number; type: string } };

function setup(send: (input: Sent) => Promise<LiveActionResult>) {
  let n = 0;
  return renderHook(() =>
    useLiveLog({
      teamId: "t1",
      matchId: "m1",
      initialLog: base,
      send: send as never,
      newId: () => `e${++n}`,
      clock: () => 1_000 * n,
    }),
  );
}

const stored = (...events: Sent["event"][]): RecordedEvent[] =>
  [...base, ...events.map((event, i) => ({ ...event, sequence: i + 2 }))] as RecordedEvent[];

describe("useLiveLog", () => {
  test("starts with the log of the server and nothing pending", () => {
    const { result } = setup(vi.fn());
    expect(result.current.log).toEqual(base);
    expect(result.current.pending).toBe(0);
    expect(result.current.failure).toBeNull();
  });

  test("records one event with an id and an instant made at tap time, shown at once and replaced by the server log", async () => {
    let resolve!: (result: LiveActionResult) => void;
    const send = vi.fn(() => new Promise<LiveActionResult>((r) => (resolve = r)));
    const { result } = setup(send);

    act(() => result.current.record({ type: "period-started" }));
    expect(send).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1", event: { type: "period-started", id: "e1", at: 1_000 } });
    expect(result.current.pending).toBe(1);
    expect(result.current.log.at(-1)).toMatchObject({ id: "e1", type: "period-started", sequence: 2 });

    await act(async () => resolve({ ok: true, log: stored({ id: "e1", at: 1_000, type: "period-started" }) }));
    expect(result.current.pending).toBe(0);
    expect(result.current.log).toHaveLength(2);
    expect(result.current.failure).toBeNull();
  });

  test("sends events one at a time, in tap order", async () => {
    const resolvers: Array<(result: LiveActionResult) => void> = [];
    const send = vi.fn<(input: Sent) => Promise<LiveActionResult>>(() => new Promise((r) => resolvers.push(r)));
    const { result } = setup(send);

    act(() => {
      result.current.record({ type: "period-started" });
      result.current.record({ type: "clock-paused" });
    });
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => resolvers[0]!({ ok: true, log: stored({ id: "e1", at: 1_000, type: "period-started" }) }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0].event).toMatchObject({ id: "e2", type: "clock-paused" });
    expect(result.current.log.map((event) => event.type)).toEqual(["lineup-set", "period-started", "clock-paused"]);
  });

  test("a failed append keeps the event visible as pending, shows the failure and retries the SAME event (S4.18)", async () => {
    const send = vi
      .fn<(input: Sent) => Promise<LiveActionResult>>()
      .mockResolvedValueOnce({ ok: false, code: "no-disponible", message: "Sin conexión.", retryable: true });
    const { result } = setup(send);

    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.failure).toEqual({ message: "Sin conexión.", retryable: true });
    expect(result.current.pending).toBe(1);
    expect(result.current.log.at(-1)).toMatchObject({ id: "e1", type: "clock-paused" });

    send.mockResolvedValueOnce({ ok: true, log: stored({ id: "e1", at: 1_000, type: "clock-paused" }) });
    await act(async () => result.current.retry());
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0].event).toEqual(send.mock.calls[0]![0].event);
    expect(result.current.failure).toBeNull();
    expect(result.current.pending).toBe(0);
  });

  test("a thrown error counts as a retryable failure", async () => {
    const { result } = setup(vi.fn().mockRejectedValue(new Error("network")));
    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.failure).toMatchObject({ retryable: true });
    expect(result.current.failure?.message).toMatch(/Inténtalo de nuevo/);
  });

  test("while a failure is shown nothing new is recorded", async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, code: "no-disponible", message: "x", retryable: true });
    const { result } = setup(send);
    await act(async () => result.current.record({ type: "clock-paused" }));
    await act(async () => result.current.record({ type: "clock-resumed" }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(1);
  });

  test("discarding a refused event drops what is pending and clears the failure", async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, code: "evento-no-permitido", message: "No.", retryable: false });
    const { result } = setup(send);
    await act(async () => result.current.record({ type: "clock-paused" }));
    expect(result.current.failure).toEqual({ message: "No.", retryable: false });

    act(() => result.current.discard());
    expect(result.current.failure).toBeNull();
    expect(result.current.pending).toBe(0);
    expect(result.current.log).toEqual(base);
  });

  test("an event the server already has is not shown twice", async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, code: "no-disponible", message: "x", retryable: true });
    const { result } = setup(send);
    await act(async () => result.current.record({ type: "clock-paused" }));
    send.mockResolvedValueOnce({ ok: true, log: stored({ id: "e1", at: 1_000, type: "clock-paused" }) });
    await act(async () => result.current.retry());
    expect(result.current.log.filter((event) => event.id === "e1")).toHaveLength(1);
  });
});
