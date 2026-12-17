import { describe, expect, it } from "vitest";
import { assertNever } from "@/domain/match/events";
import type { MatchWarning } from "@/domain/match/warnings";

/** Exhaustive over the warning codes: adding a code without handling it breaks the typecheck. */
function describeWarning(warning: MatchWarning): string {
  switch (warning.code) {
    case "late-substitution-clamped":
      return `clamped p${warning.period} m${warning.minute} at ${warning.playedSeconds}s`;
    case "late-substitution-period":
      return `period ${warning.period} of ${warning.max}`;
    case "max-substitutions":
      return `max ${warning.max}/${warning.count}`;
    case "too-many-on-field":
    case "starters-count":
      return `${warning.expected}/${warning.actual}`;
    case "period-over-duration":
      return `over ${warning.limitSeconds}`;
    case "period-count":
      return `count ${warning.max}`;
    case "manual-minute-period":
      return `manual ${warning.period}/${warning.max}`;
    case "tactic-ignored":
      return `tactic ignored: ${warning.reason}`;
    case "reentry":
    case "out-not-on-field":
    case "in-already-on-field":
    case "in-not-called-up":
    case "bench-player-on-field":
    case "lineup-after-start":
    case "period-state":
    case "void-ignored":
    case "goal-before-start":
    case "goal-ignored":
    case "clock-not-running":
    case "scorer-not-on-field":
    case "manual-minute-ignored":
    case "unknown-event-ignored":
      return warning.code;
    default:
      return assertNever(warning);
  }
}

describe("tactic warnings", () => {
  it("name why a stored tactical event had no effect", () => {
    expect(describeWarning({ code: "tactic-ignored", eventId: "t", reason: "not-on-field" })).toBe("tactic ignored: not-on-field");
    expect(describeWarning({ code: "unknown-event-ignored", eventId: "x" })).toBe("unknown-event-ignored");
  });
});

describe("late substitution warnings", () => {
  it("carry the data the console needs to explain them (MC3, MC4)", () => {
    expect(describeWarning({ code: "late-substitution-clamped", eventId: "l", period: 1, minute: 30, playedSeconds: 1200 })).toBe(
      "clamped p1 m30 at 1200s",
    );
    expect(describeWarning({ code: "late-substitution-period", eventId: "l", period: 3, max: 2 })).toBe("period 3 of 2");
  });
});
