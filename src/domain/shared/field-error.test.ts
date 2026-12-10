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
