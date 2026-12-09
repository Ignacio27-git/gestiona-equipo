import { ImporterError, type ImportedFixture } from "@/application/importer/team-importer";

import type { CalendarRound } from "./parse-calendar";
import { normalizeName } from "./text";

// Turns the raw calendar rows into the port's fixtures for one team. The page marks a rest
// round with the opponent "Descansa": those rounds are omitted. The page shows no kickoff time.
const REST = normalizeName("Descansa");

export function toFixtures(rounds: CalendarRound[], teamName: string): ImportedFixture[] {
  const own = normalizeName(teamName);
  const fixtures: ImportedFixture[] = [];
  let seen = false;
  for (const { round, date, matches } of rounds) {
    for (const match of matches) {
      const isHome = normalizeName(match.home) === own;
      const isAway = normalizeName(match.away) === own;
      if (!isHome && !isAway) continue;
      seen = true;
      const opponent = isHome ? match.away : match.home;
      if (normalizeName(opponent) === REST) continue;
      fixtures.push({ round, date, time: null, opponent, isHome });
    }
  }
  if (!seen) {
    throw new ImporterError("unexpected-page", "The team is not in the RFAF calendar page; use manual entry");
  }
  return fixtures;
}
