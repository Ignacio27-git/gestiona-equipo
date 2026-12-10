import { describe, expect, it } from "vitest";
import * as match from "@/domain/match";
import type { MatchEvent, MatchProjection, MatchWarning } from "@/domain/match";
import { getFormatPreset } from "@/domain/team";

describe("match public entry", () => {
  it("exports exactly the public runtime surface", () => {
    expect(Object.keys(match).sort()).toEqual([
      "VOIDABLE_TYPES",
      "assertNever",
      "checkAppend",
      "fairShareSeconds",
      "floorMinutes",
      "isVoidable",
      "orderByLeastPlayed",
      "projectMatch",
      "sameEventContent",
    ]);
  });

  it("keeps the internals private", () => {
    for (const internal of ["resolveVoids", "canonicalOrder", "foldMatch", "validateLog", "lockedPeriodEnd", "recorded"]) {
      expect(match).not.toHaveProperty(internal);
    }
  });

  it("exposes the voidable types and the minute helpers with their documented values", () => {
    expect(match.VOIDABLE_TYPES).toEqual([
      "substitution",
      "clock-paused",
      "clock-resumed",
      "period-ended",
      "void",
      "goal-scored",
      "opponent-goal-scored",
    ]);
    expect(match.floorMinutes(119)).toBe(1);
    expect(match.fairShareSeconds(1200, 7, 10)).toBe(840);
    expect(match.orderByLeastPlayed([{ seconds: 9 }, { seconds: 2 }])).toEqual([{ seconds: 2 }, { seconds: 9 }]);
  });

  it("works end to end: validate an append, then project the log", () => {
    const first: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: [] };
    const checked = match.checkAppend([], first);
    expect(checked).toEqual({ ok: true, value: first });
    const projected = match.projectMatch([{ ...first, sequence: 1 }], getFormatPreset("F7"), 0);
    if (!projected.ok) throw new Error("expected ok");
    const projection: MatchProjection = projected.value;
    const warnings: readonly MatchWarning[] = projection.warnings;
    expect(projection.calledUp).toEqual(["a"]);
    expect(warnings).toEqual([{ code: "starters-count", eventId: "l", expected: 7, actual: 1 }]);
  });
});
