import { describe, expect, it } from "vitest";
import type { RecordedEvent } from "@/domain/match/events";
import { validateLog } from "@/domain/match/validate-log";

const start: RecordedEvent = { id: "e1", at: 100, type: "period-started", sequence: 1 };
const pause: RecordedEvent = { id: "e2", at: 200, type: "clock-paused", sequence: 2 };

describe("validateLog", () => {
  it("accepts a structurally valid log and returns it unchanged", () => {
    const result = validateLog([start, pause]);
    expect(result).toEqual({ ok: true, value: [start, pause] });
  });

  it("accepts an empty log", () => {
    expect(validateLog([])).toEqual({ ok: true, value: [] });
  });

  it("does not depend on input order", () => {
    expect(validateLog([pause, start]).ok).toBe(true);
  });

  it("rejects an empty event id with its index", () => {
    const result = validateLog([start, { ...pause, id: "  " }]);
    expect(result).toEqual({ ok: false, error: [{ field: "eventId", code: "required", index: 1 }] });
  });

  it("rejects a duplicate event id on the later occurrence", () => {
    const result = validateLog([start, { ...pause, id: "e1" }]);
    expect(result).toEqual({
      ok: false,
      error: [{ field: "eventId", code: "duplicate", eventId: "e1", index: 1 }],
    });
  });

  it.each([
    ["a fraction", 1.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["an unsafe integer", Number.MAX_SAFE_INTEGER + 1],
  ])("rejects %s as an instant", (_label, at) => {
    const result = validateLog([{ ...start, at }]);
    expect(result).toEqual({
      ok: false,
      error: [{ field: "at", code: "not-integer", eventId: "e1", index: 0 }],
    });
  });

  it("rejects a non-numeric instant", () => {
    const bad = { ...start, at: "10" as unknown as number };
    expect(validateLog([bad])).toEqual({
      ok: false,
      error: [{ field: "at", code: "not-integer", eventId: "e1", index: 0 }],
    });
  });

  it("reports every fault in the log", () => {
    const result = validateLog([
      { ...start, at: 0.5 },
      { ...pause, id: "e1" },
      { ...pause, id: "" },
    ]);
    expect(result).toEqual({
      ok: false,
      error: [
        { field: "at", code: "not-integer", eventId: "e1", index: 0 },
        { field: "eventId", code: "duplicate", eventId: "e1", index: 1 },
        { field: "eventId", code: "required", index: 2 },
      ],
    });
  });
});
