import { describe, expect, it } from "vitest";
import type { ErrorCode, FieldError, FieldPath } from "@/domain/shared/field-error";

describe("FieldError extensions for match events", () => {
  it("accepts the event-related field paths", () => {
    const paths: FieldPath[] = ["eventId", "at", "targetId", "playerId", "now"];
    expect(paths).toHaveLength(5);
  });

  it("accepts the event-related error codes", () => {
    const codes: ErrorCode[] = ["unknown-event", "not-voidable", "next-period-started"];
    expect(codes).toHaveLength(3);
  });

  it("carries an optional eventId on a field error", () => {
    const error: FieldError = { field: "targetId", code: "unknown-event", eventId: "e1" };
    expect(error).toEqual({ field: "targetId", code: "unknown-event", eventId: "e1" });
  });
});

describe("FieldError extensions for the match calendar", () => {
  it("accepts the match field paths", () => {
    const paths: FieldPath[] = ["opponent", "date", "time", "round", "competition", "isHome"];
    expect(paths).toEqual(["opponent", "date", "time", "round", "competition", "isHome"]);
  });

  it("accepts the date and time error codes", () => {
    const codes: ErrorCode[] = ["invalid-date", "invalid-time", "nonexistent-time"];
    expect(codes).toEqual(["invalid-date", "invalid-time", "nonexistent-time"]);
  });
});

describe("FieldError extensions for formations", () => {
  it("accepts the formation slot field paths", () => {
    const paths: FieldPath[] = ["slots", "slots.id", "slots.role", "slots.x", "slots.y"];
    expect(paths).toEqual(["slots", "slots.id", "slots.role", "slots.x", "slots.y"]);
  });

  it("carries a slot index on a slot error without a new error code", () => {
    const error: FieldError = { field: "slots.x", code: "out-of-range", min: 0, max: 1, index: 2 };
    expect(error).toEqual({ field: "slots.x", code: "out-of-range", min: 0, max: 1, index: 2 });
  });
});

describe("FieldError extensions for allowed values", () => {
  it("carries the allowed values on a not-allowed error", () => {
    const code: ErrorCode = "not-allowed";
    const error: FieldError = { field: "playersOnField", code, allowed: [7, 8, 11] };
    expect(error).toEqual({ field: "playersOnField", code: "not-allowed", allowed: [7, 8, 11] });
  });
});
