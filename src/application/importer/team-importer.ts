/**
 * Port for importing a team's squad and calendar from an external source.
 * Provisional DTOs (step 0.6 spike): they only carry what the club needs, and
 * source identifiers are opaque so callers cannot interpret them (D-04, D-06).
 */

import type { TeamSourceLinks } from "@/application/access/admin-ports";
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

// Persistence of an import (step 3.2). Counts only travel back: no player or club names (D-45, D-17).

/** One squad member to store: the name is the only field kept (RI-10), plus its source ref. */
export interface ImportPlayerRow {
  readonly name: string;
  /** Plain normalized key of the RFAF item (RR-12): matches stored rows across renames. */
  readonly sourceRef: string | null;
}

/** One fixture with a known date. `round` is 1..99 or null. */
export interface ImportMatchRow {
  readonly opponent: string;
  readonly isHome: boolean;
  /** ISO date (YYYY-MM-DD), already the Madrid calendar day. */
  readonly date: string;
  readonly round: number | null;
  /** Null when the fixture has no round: such a match is matched by its natural key only (RR-12). */
  readonly sourceRef: string | null;
}

/** What goes to the database in one transaction. */
export interface ImportRows {
  readonly players: readonly ImportPlayerRow[];
  readonly matches: readonly ImportMatchRow[];
}

/** Rows the import wrote, existing rows it linked (only their `source_ref`) and rows it skipped. */
export interface ImportCounts {
  readonly playersAdded: number;
  readonly playersLinked: number;
  readonly playersSkipped: number;
  readonly matchesAdded: number;
  readonly matchesLinked: number;
  readonly matchesSkipped: number;
}

/**
 * Shown to the admin: the counts (blank rows already folded into the skipped figures), the fixtures dropped
 * for having no date (RI-7) and whether the links were registered by someone else meanwhile (RO-1 S3).
 */
export type ImportSummary = ImportCounts & {
  readonly fixturesWithoutDate: number;
  readonly linksAlreadyRegistered: boolean;
};

/** The mapped import: rows to store, fixtures without a date and the blank rows dropped (counted as skipped). */
export type ImportPayload = ImportRows & {
  readonly fixturesWithoutDate: number;
  readonly blankPlayers: number;
  readonly blankMatches: number;
};

/** The source links of a team (3.1). Insert-only in this step: editing them is step 3.3. */
export interface TeamSourceStore {
  find(teamId: string): Promise<TeamSourceLinks | null>;
  /** Plain INSERT. Throws `SourceAlreadyRegistered` (source-registration.ts) when the team already has a row (never overwrites). */
  add(teamId: string, links: TeamSourceLinks): Promise<void>;
}

/** One transactional, insert-only, deduplicating import of the rows (the `import_team_from_source` RPC). */
export interface TeamImportStore {
  importTeam(teamId: string, rows: ImportRows): Promise<ImportCounts>;
}

// Current state of a team for the refresh plan (step 3.3). Read-only, admin only.

/** A player of the team as stored: archived ones included, so the plan can tell silent skips from links. */
export interface SourcePlayerRow {
  readonly id: string;
  readonly name: string;
  readonly sourceRef: string | null;
  readonly archived: boolean;
}

/** A match of the team as stored. `hasEvents` marks a match that was played (touched by a link at most, Q2). */
export interface SourceMatchRow {
  readonly id: string;
  readonly opponent: string;
  /** ISO date (YYYY-MM-DD). */
  readonly date: string;
  readonly isHome: boolean;
  readonly round: number | null;
  readonly sourceRef: string | null;
  readonly archived: boolean;
  readonly hasEvents: boolean;
}

export interface SourceState {
  readonly players: readonly SourcePlayerRow[];
  readonly matches: readonly SourceMatchRow[];
}

/** Reads the stored rows of a team (the `team_source_state` RPC). Throws `SourceStateDenied` / `SourceStateNotFound`. */
export interface TeamSourceState {
  read(teamId: string): Promise<SourceState>;
}
