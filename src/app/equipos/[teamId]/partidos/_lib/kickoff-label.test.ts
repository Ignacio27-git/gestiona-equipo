import { describe, expect, it } from "vitest";

import { kickoffLabel, TIME_TO_CONFIRM } from "@/app/equipos/[teamId]/partidos/_lib/kickoff-label";

describe("kickoffLabel", () => {
  it("shows the Madrid weekday, day, month and time of a timed match (winter, CET)", () => {
    // 2026-12-20 16:00 Madrid = 15:00Z.
    expect(kickoffLabel({ date: "2026-12-20", kickoffAt: Date.parse("2026-12-20T15:00:00Z") })).toBe("dom, 20 dic · 16:00");
  });

  it("uses Madrid summer time (CEST) and es-ES month names", () => {
    // 2026-07-12 18:00 Madrid = 16:00Z.
    expect(kickoffLabel({ date: "2026-07-12", kickoffAt: Date.parse("2026-07-12T16:00:00Z") })).toBe("dom, 12 jul · 18:00");
  });

  it("keeps the Madrid day for a late kickoff, whatever the server zone is", () => {
    // 2026-12-20 23:30 Madrid = 22:30Z, still the 20th.
    expect(kickoffLabel({ date: "2026-12-20", kickoffAt: Date.parse("2026-12-20T22:30:00Z") })).toBe("dom, 20 dic · 23:30");
  });

  it("says the time is to be confirmed when the match has no kickoff instant (S13.2)", () => {
    expect(TIME_TO_CONFIRM).toBe("Hora por confirmar");
    expect(kickoffLabel({ date: "2026-12-20", kickoffAt: null })).toBe("dom, 20 dic · Hora por confirmar");
    expect(kickoffLabel({ date: "2026-03-01", kickoffAt: null })).toBe("dom, 1 mar · Hora por confirmar");
  });
});
