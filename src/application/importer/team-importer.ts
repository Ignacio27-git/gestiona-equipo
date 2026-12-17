/**
 * Port for importing a team's squad and calendar from an external source.
 * Provisional DTOs (step 0.6 spike): they only carry what the club needs, and
 * source identifiers are opaque so callers cannot interpret them (D-04, D-06).
 */

import type { Result } from "@/domain/shared/result";

declare const sourceRefBrand: unique symbol;

/** Opaque reference to an item in the external source. Only the adapter understands it. */
export type SourceRef = string & { readonly [sourceRefBrand]: true };

/**
 * Where to import a team from (D-28): the two source URLs the administrator pasted. They are
 * opaque to callers; only the adapter validates and understands them.
 */
export interface TeamImportSource {
  calendarUrl: string;
  teamUrl: string;
}

export interface ImportedPlayer {
  name: string;
  /** Null when the source shows no number for the player. */
  shirtNumber: number | null;
}

export interface ImportedSquad {
  teamRef: SourceRef;
  teamName: string;
  players: ImportedPlayer[];
}

export interface ImportedFixture {
  round: number | null;
  /** ISO date (YYYY-MM-DD) or null when the source shows none. */
  date: string | null;
  /** 24-hour time (HH:mm) or null when the source shows none. */
  time: string | null;
  opponent: string;
  isHome: boolean;
}

export interface TeamImporter {
  /** Imports one team's squad and calendar from the two pasted URLs. No navigation (D-28). */
  importTeam(source: TeamImportSource): Promise<{ squad: ImportedSquad; fixtures: ImportedFixture[] }>;
}

export type ImporterFailure =
  | "blocked"
  | "limit-exceeded"
  | "misconfigured"
  | "unavailable"
  | "unexpected-page";

/** The only error callers need to handle: show manual entry, optionally with the reason. */
export class ImporterError extends Error {
  constructor(
    readonly reason: ImporterFailure,
    message: string,
  ) {
    super(message);
    this.name = "ImporterError";
  }
}

/** Which pasted link a validation problem belongs to. */
export type TeamSourceField = "calendarUrl" | "teamUrl";

/**
 * Checks the two pasted links without any I/O and reports every wrong field. The accepted value is
 * normalized (no fragments). The importer applies the same rules before it requests anything.
 */
export interface TeamSourceValidator {
  check(source: TeamImportSource): Result<TeamImportSource, TeamSourceField[]>;
}
