import { madridDate } from "@/application/match/madrid-time";
import { isFamilyToken } from "@/domain/family";
import { splitCalendar } from "@/domain/match";

import type { FamilyCalendarDeps, FamilyMatch } from "./ports";

/** What the public page renders: the team name and its matches around today (Madrid), no player data. */
export interface FamilyCalendarView {
  readonly teamName: string;
  /** Soonest first; a match of today stays here until Madrid midnight. */
  readonly upcoming: readonly FamilyMatch[];
  /** Most recent first. */
  readonly played: readonly FamilyMatch[];
}

/**
 * The calendar behind a family link, or null when there is none to show. A malformed token is rejected by
 * shape before any port call (FC-4); the source only ever sees the hash (FC-2). `now` is data (D-04). A source
 * failure propagates: an outage must not look like a revoked link.
 */
export async function familyCalendar(
  deps: FamilyCalendarDeps,
  token: unknown,
  now: number,
): Promise<FamilyCalendarView | null> {
  if (!isFamilyToken(token)) return null;
  const data = await deps.source.read(deps.tokens.hash(token));
  if (data === null) return null;
  const { upcoming, played } = splitCalendar(data.matches, madridDate(now));
  return { teamName: data.teamName, upcoming, played };
}
