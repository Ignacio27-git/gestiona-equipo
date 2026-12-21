import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import type { ReleaseTransportResult } from "@/application/match/release-on-leave";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { MatchEvent, MatchId } from "@/domain/match";

import type { LeaveReleaseSender } from "./leave-release-transport";
import { useLeaveRelease } from "./use-leave-release";

const MATCH = "m1";
const MIN = 60_000;
const FORMAT = { playersOnField: 2, periods: 1, periodMinutes: 10, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" as const } } };
const LINEUP: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a", "b"], bench: [] };
const KICKOFF: MatchEvent = { id: "k", at: 0, type: "period-started" };
const FINAL: MatchEvent = { id: "f", at: 10 * MIN, type: "period-ended" };
const FENCE = { deviceId: "dev", epoch: 3 };

let store: LocalEventLog;
let sender: ReturnType<typeof vi.fn<LeaveReleaseSender>>;

async function seed(events: readonly MatchEvent[], synced = events.length) {
  for (const event of events) await store.append(MATCH as MatchId, event);
  await store.markSynced(
    MATCH as MatchId,
    events.slice(0, synced).map((event, index) => ({ eventId: event.id, sequence: index + 1 })),
    [],
    1,
  );
  await store.setClaim({ matchId: MATCH, deviceId: FENCE.deviceId, epoch: FENCE.epoch, status: "held", claimedAt: 1 });
}

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

function setup(options: { replanKey?: string; store?: LocalEventLog | null; hold?: boolean; onRestored?: () => void } = {}) {
  return renderHook(
    (props: { replanKey: string }) =>
      useLeaveRelease({
        teamId: "t1",
        matchId: MATCH,
        format: FORMAT,
        store: options.store === undefined ? store : options.store,
        replanKey: props.replanKey,
        sender,
        hold: options.hold,
        onRestored: options.onRestored,
      }),
    { initialProps: { replanKey: options.replanKey ?? "a" } },
  );
}

beforeEach(() => {
  store = createVolatileLocalEventLog();
  sender = vi.fn<LeaveReleaseSender>(async (): Promise<ReleaseTransportResult> => ({ ok: true }));
});

describe("useLeaveRelease: release when leaving an ended, synced match (MRC-7, PD-8)", () => {
  test("unmounting the console sends the release once and marks the local claim released (S49)", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    const view = setup();
    await flush();
    expect(sender).not.toHaveBeenCalled();
    view.unmount();
    await flush();
    expect(sender).toHaveBeenCalledExactlyOnceWith(MATCH, FENCE, { unloading: false });
    expect((await store.getClaim(MATCH))?.status).toBe("released");
    expect((await store.getClaim(MATCH))?.epoch).toBe(3);
  });

  test("pagehide sends it once and the unmount after it does not send it again (S49.5)", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    const view = setup();
    await flush();
    act(() => window.dispatchEvent(new Event("pagehide")));
    expect(sender).toHaveBeenCalledExactlyOnceWith(MATCH, FENCE, { unloading: true });
    view.unmount();
    await flush();
    expect(sender).toHaveBeenCalledOnce();
  });

  test("sends nothing while the claim is held and the console stays open (S49.3)", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    setup();
    await flush();
    expect(sender).not.toHaveBeenCalled();
  });

  test("leaving with a row pending keeps the claim (S49.4)", async () => {
    await seed([LINEUP, KICKOFF, FINAL], 2);
    const view = setup();
    await flush();
    act(() => window.dispatchEvent(new Event("pagehide")));
    view.unmount();
    await flush();
    expect(sender).not.toHaveBeenCalled();
    expect((await store.getClaim(MATCH))?.status).toBe("held");
  });

  test("a match that has not ended is never released (S49.7)", async () => {
    await seed([LINEUP, KICKOFF]);
    const view = setup();
    await flush();
    view.unmount();
    await flush();
    expect(sender).not.toHaveBeenCalled();
  });

  test("invalidate() right after recording keeps the claim until the plan is recomputed", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    const view = setup();
    await flush();
    act(() => view.result.current.invalidate());
    view.unmount();
    await flush();
    expect(sender).not.toHaveBeenCalled();
  });

  test("an event still waiting to be stored on the device holds the release back", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    const view = setup({ hold: true });
    await flush();
    view.unmount();
    await flush();
    expect(sender).not.toHaveBeenCalled();
  });

  test("a new replan key recomputes the plan: pending before, synced after", async () => {
    await seed([LINEUP, KICKOFF, FINAL], 2);
    const view = setup({ replanKey: "pending" });
    await flush();
    await store.markSynced(MATCH as MatchId, [{ eventId: "f", sequence: 3 }], [], 2);
    view.rerender({ replanKey: "synced" });
    await flush();
    view.unmount();
    await flush();
    expect(sender).toHaveBeenCalledExactlyOnceWith(MATCH, FENCE, { unloading: false });
  });

  test("sends nothing before the device log is open", async () => {
    const view = setup({ store: null });
    await flush();
    view.unmount();
    expect(sender).not.toHaveBeenCalled();
  });

  test("a failing or never-answering sender never throws out of the unmount (R4.17, S71.1)", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    sender.mockImplementation(() => new Promise<never>(() => undefined));
    const view = setup();
    await flush();
    expect(() => view.unmount()).not.toThrow();

    sender.mockReset().mockRejectedValue(new Error("offline"));
    const again = setup();
    await flush();
    expect(() => again.unmount()).not.toThrow();
    await flush();
    expect((await store.getClaim(MATCH))?.status).toBe("held");
  });

  test("a page restored from the back-forward cache after a pagehide release asks the console to re-check its claim", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    const onRestored = vi.fn();
    setup({ onRestored });
    await flush();
    act(() => window.dispatchEvent(new Event("pagehide")));
    act(() => window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })));
    expect(onRestored).toHaveBeenCalledOnce();
  });

  test("a pageshow without a release in between does nothing", async () => {
    await seed([LINEUP, KICKOFF, FINAL]);
    const onRestored = vi.fn();
    setup({ onRestored });
    await flush();
    act(() => window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })));
    expect(onRestored).not.toHaveBeenCalled();
  });
});
