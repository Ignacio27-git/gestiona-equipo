import { describe, expect, it } from "vitest";

import { toTeamSummary } from "@/application/access/team-summary";
import { FORMAT_PRESETS } from "@/domain/team";

const ID = "6f1a7b8e-0000-4000-8000-000000000001";

describe("toTeamSummary", () => {
  it("maps a valid row to a summary with a trimmed name and the stored format", () => {
    const result = toTeamSummary({ id: ID, name: "  Benjamín A ", format: FORMAT_PRESETS.F7 });

    expect(result).toEqual({ ok: true, value: { id: ID, name: "Benjamín A", format: FORMAT_PRESETS.F7 } });
  });

  it("rejects a blank name with a field error", () => {
    const result = toTeamSummary({ id: ID, name: "   ", format: FORMAT_PRESETS.F7 });

    expect(result).toEqual({ ok: false, error: [{ field: "name", code: "required" }] });
  });

  it("rejects an invalid format and a missing id", () => {
    const result = toTeamSummary({ id: "", name: "A", format: { ...FORMAT_PRESETS.F7, playersOnField: 40 } });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContainEqual({ field: "id", code: "required" });
    expect(result.error).toContainEqual({ field: "playersOnField", code: "not-allowed", allowed: [7, 8, 11] });
  });

  it("rejects a row that is not an object", () => {
    expect(toTeamSummary(null).ok).toBe(false);
  });
});
