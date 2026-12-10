/** Shared fixture for the match use-case tests: in-memory team and matches with a movable fixed clock. */
import type { MatchDeps } from "@/application/match/ports";
import type { MatchFormat } from "@/domain/team";

import { createInMemoryMatches } from "./in-memory-matches";
import { createInMemoryTeam, type InMemoryTeamOptions } from "./in-memory-team";

export const COACH = { userId: "u-coach", isClubAdmin: false };

export const F7_2X25: MatchFormat = {
  playersOnField: 7,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 5 } },
};

/** 2026-12-20 10:00 UTC, i.e. 11:00 in Madrid on the match day used across the match tests. */
export const MATCH_DAY_MORNING = Date.UTC(2026, 11, 20, 10, 0);

/** Use-case dependencies over the in-memory adapters and a movable fixed clock. */
export async function matchSetup(
  options: InMemoryTeamOptions & { kitName?: string | null; now?: number } = {},
) {
  const { kitName, now, ...teamOptions } = options;
  const memory = createInMemoryTeam(teamOptions);
  const seeded = await memory.seedTeam("Benjamín", { format: F7_2X25, kitName: kitName === undefined ? "Home" : kitName });
  const matches = createInMemoryMatches();
  const clock = { current: now ?? MATCH_DAY_MORNING, now() { return this.current; } };
  const deps: MatchDeps = { team: memory.team, matches, newId: memory.deps.newId, clock };
  return { ...memory, ...seeded, matches, clock, deps };
}
