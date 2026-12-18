import { matchRef, playerRef } from "./source-ref";
import type { ImportedFixture, ImportedPlayer, ImportMatchRow, ImportPayload, ImportPlayerRow } from "./team-importer";

/** The database accepts 1..60 characters for a player name and at most 60 for an opponent (RI-8). */
export const MAX_TEXT_LENGTH = 60;

const MIN_ROUND = 1;
const MAX_ROUND = 99;

/**
 * Whitespace runs collapse to one space, the ends are trimmed and the value is cut to 60 code points (never
 * through a surrogate pair). Case and accents are kept: the database normalizes only to compare (RI-3).
 */
export function cleanText(value: string): string {
  const collapsed = value.replace(/\s+/g, " ").trim();
  return Array.from(collapsed).slice(0, MAX_TEXT_LENGTH).join("").trimEnd();
}

const round = (value: number | null): number | null =>
  value !== null && Number.isInteger(value) && value >= MIN_ROUND && value <= MAX_ROUND ? value : null;

/**
 * Maps what the RFAF adapter returned to the rows to store: names only (RI-10) plus the derived `source_ref`
 * (RR-12, computed on the cleaned text), page order kept, fixtures
 * without a date counted and dropped (RI-7). A blank name or opponent is dropped rather than failing the
 * whole import, but it is counted (`blankPlayers`, `blankMatches`) so the caller reports it as skipped. Pure: no clock, so past rounds are imported like future ones (RI-9).
 */
export function buildImportPayload(
  players: readonly ImportedPlayer[],
  fixtures: readonly ImportedFixture[],
): ImportPayload {
  const playerRows: ImportPlayerRow[] = [];
  let blankPlayers = 0;
  for (const player of players) {
    const name = cleanText(player.name);
    if (name === "") blankPlayers += 1;
    else playerRows.push({ name, sourceRef: playerRef(name) });
  }

  const matches: ImportMatchRow[] = [];
  let fixturesWithoutDate = 0;
  let blankMatches = 0;
  for (const fixture of fixtures) {
    if (fixture.date === null) {
      fixturesWithoutDate += 1;
      continue;
    }
    const opponent = cleanText(fixture.opponent);
    if (opponent === "") blankMatches += 1;
    else {
      const validRound = round(fixture.round);
      matches.push({
        opponent,
        isHome: fixture.isHome,
        date: fixture.date,
        round: validRound,
        sourceRef: matchRef({ round: validRound, isHome: fixture.isHome, opponent }),
      });
    }
  }
  return { players: playerRows, matches, fixturesWithoutDate, blankPlayers, blankMatches };
}
