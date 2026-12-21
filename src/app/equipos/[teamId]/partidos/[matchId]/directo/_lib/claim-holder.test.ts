import { describe, expect, it } from "vitest";

import { clockTime, lastSyncOf } from "./claim-holder";

describe("clockTime", () => {
  it("prints the hour and minute of an ISO instant in the given zone", () => {
    expect(clockTime("2026-12-21T10:42:09Z", "UTC")).toBe("10:42");
    expect(clockTime("2026-12-21T10:42:09Z", "Asia/Tokyo")).toBe("19:42");
  });

  it("pads the hour and keeps 24-hour time", () => {
    expect(clockTime("2026-12-21T07:05:00Z", "UTC")).toBe("07:05");
    expect(clockTime("2026-12-21T21:30:00Z", "UTC")).toBe("21:30");
  });

  it("answers null for an instant that cannot be read", () => {
    expect(clockTime("not a date", "UTC")).toBeNull();
  });
});

describe("lastSyncOf (A5)", () => {
  it("prefers the time of the holder's last accepted push (S40)", () => {
    expect(lastSyncOf({ epoch: 2, claimedAt: "2026-12-21T09:00:00Z", syncedAt: "2026-12-21T10:42:00Z" }, "UTC")).toEqual({ kind: "synced", time: "10:42" });
  });

  it("falls back to the claim time when nothing was pushed (S40.1)", () => {
    expect(lastSyncOf({ epoch: 2, claimedAt: "2026-12-21T09:00:00Z", syncedAt: null }, "UTC")).toEqual({ kind: "claimed", time: "09:00" });
  });

  it("answers null when the server told neither time", () => {
    expect(lastSyncOf({ epoch: 2, claimedAt: null, syncedAt: null }, "UTC")).toBeNull();
  });
});
