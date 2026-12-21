import { describe, expect, it } from "vitest";

import type { SyncEngineState } from "@/application/match/sync-engine";

import { syncChip } from "./sync-chip";

const IDLE: SyncEngineState = { kind: "idle" };
const STALLED: SyncEngineState = { kind: "stalled", eventId: "e3", reason: "invalid", message: "No se puede subir este evento." };

describe("syncChip (ES-9, S21, S66)", () => {
  it("is synced with nothing pending while online", () => {
    expect(syncChip({ online: true, pending: 0, state: IDLE })).toEqual({ kind: "synced" });
  });

  it("is pending(n) with rows waiting while online", () => {
    expect(syncChip({ online: true, pending: 2, state: IDLE })).toEqual({ kind: "pending", pending: 2, sessionExpired: false });
    expect(syncChip({ online: true, pending: 7, state: { kind: "pushing" } })).toEqual({ kind: "pending", pending: 7, sessionExpired: false });
  });

  it("is offline when the device is offline, with the rows it keeps", () => {
    expect(syncChip({ online: false, pending: 2, state: IDLE })).toEqual({ kind: "offline", pending: 2 });
    expect(syncChip({ online: false, pending: 0, state: { kind: "offline" } })).toEqual({ kind: "offline", pending: 0 });
  });

  it("is error naming the event for a rejection stall, with Reintentar and Descartar, above offline", () => {
    const expected = { kind: "error", cause: "stalled", eventId: "e3", message: "No se puede subir este evento.", canRetry: true, canDiscard: true };
    expect(syncChip({ online: true, pending: 3, state: STALLED })).toEqual(expected);
    expect(syncChip({ online: false, pending: 3, state: STALLED })).toEqual(expected);
  });

  it("is error without Reintentar or Descartar when the claim is lost (S70.2)", () => {
    expect(syncChip({ online: true, pending: 0, state: { kind: "claim-lost" } })).toEqual({
      kind: "error",
      cause: "claim-lost",
      canRetry: false,
      canDiscard: false,
    });
  });

  it("never shows error for a transient failure: backoff is pending, and so is an expired session (S9)", () => {
    expect(syncChip({ online: true, pending: 4, state: { kind: "backoff", attempt: 3 } })).toEqual({ kind: "pending", pending: 4, sessionExpired: false });
    expect(syncChip({ online: true, pending: 4, state: { kind: "session-expired", attempt: 1 } })).toEqual({ kind: "pending", pending: 4, sessionExpired: true });
  });

  it("is synced after a transient failure that left nothing pending", () => {
    expect(syncChip({ online: true, pending: 0, state: { kind: "backoff", attempt: 1 } })).toEqual({ kind: "synced" });
  });
});
