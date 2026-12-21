import { describe, expect, it } from "vitest";

import { parseRecordingFence } from "./parse-fence";

const DEVICE = "d0000000-0000-4000-8000-00000000000d";

describe("parseRecordingFence", () => {
  it("accepts a device id and a whole-number epoch", () => {
    expect(parseRecordingFence({ deviceId: DEVICE, epoch: 3 })).toEqual({ ok: true, value: { deviceId: DEVICE, epoch: 3 } });
    expect(parseRecordingFence({ deviceId: DEVICE.toUpperCase(), epoch: 0 })).toEqual({ ok: true, value: { deviceId: DEVICE, epoch: 0 } });
  });

  it("treats an absent fence as no fence (an unclaimed match, S47.2)", () => {
    expect(parseRecordingFence(undefined)).toEqual({ ok: true, value: null });
  });

  it("keeps only the two known fields", () => {
    expect(parseRecordingFence({ deviceId: DEVICE, epoch: 1, extra: "x" })).toEqual({ ok: true, value: { deviceId: DEVICE, epoch: 1 } });
  });

  it.each([
    ["null", null, { field: "deviceId", code: "required" }],
    ["a string", "x", { field: "deviceId", code: "required" }],
    ["a malformed device id", { deviceId: "nope", epoch: 1 }, { field: "deviceId", code: "required" }],
    ["a missing epoch", { deviceId: DEVICE }, { field: "epoch", code: "not-integer" }],
    ["a fractional epoch", { deviceId: DEVICE, epoch: 1.5 }, { field: "epoch", code: "not-integer" }],
    ["a negative epoch", { deviceId: DEVICE, epoch: -1 }, { field: "epoch", code: "not-integer" }],
    ["a textual epoch", { deviceId: DEVICE, epoch: "2" }, { field: "epoch", code: "not-integer" }],
  ])("rejects %s", (_name, input, issue) => {
    expect(parseRecordingFence(input)).toEqual({ ok: false, error: [issue] });
  });
});
