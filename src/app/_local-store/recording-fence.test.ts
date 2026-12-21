import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";

const device = vi.hoisted(() => ({ log: null as LocalEventLog | null, fail: false }));
vi.mock("./local-event-log", () => ({
  openLocalEventLog: async () => {
    if (device.fail) throw new Error("blocked");
    return { log: device.log!, durable: true };
  },
}));

import { readRecordingFence } from "./recording-fence";

const claim = (status: "held" | "lost" | "released", epoch = 4) => ({ matchId: "m1", deviceId: "dev-1", epoch, status, claimedAt: 0 });

beforeEach(() => {
  device.log = createVolatileLocalEventLog();
  device.fail = false;
});

describe("readRecordingFence (PD-4, S47.3)", () => {
  it("returns the device id and epoch while this device holds the claim", async () => {
    await device.log!.setClaim(claim("held", 4));
    expect(await readRecordingFence("m1")).toEqual({ deviceId: "dev-1", epoch: 4 });
    await device.log!.setClaim(claim("held", 7));
    expect(await readRecordingFence("m1")).toEqual({ deviceId: "dev-1", epoch: 7 });
  });

  it.each(["lost", "released"] as const)("sends no token when the claim is %s", async (status) => {
    await device.log!.setClaim(claim(status));
    expect(await readRecordingFence("m1")).toBeNull();
  });

  it("sends no token for a match this device never claimed or another match's claim", async () => {
    expect(await readRecordingFence("m1")).toBeNull();
    await device.log!.setClaim({ ...claim("held"), matchId: "m2" });
    expect(await readRecordingFence("m1")).toBeNull();
  });

  it("sends no token, never throwing, when the device log cannot be opened", async () => {
    device.fail = true;
    expect(await readRecordingFence("m1")).toBeNull();
  });
});
