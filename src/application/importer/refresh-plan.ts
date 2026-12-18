import { normalizeKey } from "./source-ref";
import type { SourceMatchRow, SourcePlayerRow, SourceState } from "./team-importer";

/** One RFAF player with its derived ref (null never happens for players, but the decision is shared with matches). */
export interface IncomingPlayer {
  readonly name: string;
  readonly sourceRef: string | null;
}

/** One dated RFAF fixture. `sourceRef` is null when the fixture has no round (matched by natural key only). */
export interface IncomingMatch {
  readonly opponent: string;
  readonly isHome: boolean;
  readonly date: string;
  readonly round: number | null;
  readonly sourceRef: string | null;
}

export interface RefreshIncoming {
  readonly players: readonly IncomingPlayer[];
  readonly matches: readonly IncomingMatch[];
  readonly fixturesWithoutDate: number;
}

export interface MatchLabel {
  readonly opponent: string;
  readonly isHome: boolean;
  readonly date: string;
  readonly round: number | null;
}

export type WarningItem =
  | { readonly entity: "player"; readonly name: string }
  | ({ readonly entity: "match" } & MatchLabel);

/** Warnings never write anything (RR-7). */
export type RefreshWarning =
  | { readonly kind: "player-missing"; readonly player: { readonly name: string } }
  | { readonly kind: "match-missing"; readonly match: MatchLabel; readonly hasEvents: boolean }
  | { readonly kind: "match-date-changed"; readonly match: MatchLabel; readonly upstreamDate: string; readonly hasEvents: boolean }
  | { readonly kind: "ambiguous"; readonly item: WarningItem }
  | { readonly kind: "ref-conflict"; readonly item: WarningItem };

export interface PlayerAddition {
  readonly name: string;
  readonly sourceRef: string | null;
}

export interface MatchAddition extends MatchLabel {
  readonly sourceRef: string | null;
}

/** An existing unlinked row that only receives its `source_ref`; it is named as we store it. */
export interface PlayerLink {
  readonly id: string;
  readonly name: string;
  readonly sourceRef: string;
}

export interface MatchLink extends MatchLabel {
  readonly id: string;
  readonly sourceRef: string;
  readonly hasEvents: boolean;
}

export interface RefreshPlan {
  readonly additions: { readonly players: readonly PlayerAddition[]; readonly matches: readonly MatchAddition[] };
  readonly links: { readonly players: readonly PlayerLink[]; readonly matches: readonly MatchLink[] };
  readonly warnings: readonly RefreshWarning[];
  readonly fixturesWithoutDate: number;
}

/** A stored or just-planned row, reduced to what the decision needs. */
interface Row {
  readonly id: string | null;
  readonly key: string;
  readonly archived: boolean;
  sourceRef: string | null;
  /** Match rows only: which stored row this is (for the missing and date-changed warnings). */
  readonly stored: SourceMatchRow | null;
}

type Decision<R> =
  | { readonly kind: "skip" }
  | { readonly kind: "conflict" }
  | { readonly kind: "ambiguous" }
  | { readonly kind: "link"; readonly row: R }
  | { readonly kind: "add" };

/**
 * The shared per-row decision (P1), in its normative order. `byRef` is every row holding the item's ref and
 * `sameKey` the rows with the same natural key. Identical to the SQL of `import_team_from_source`.
 */
function decide<R extends { sourceRef: string | null; archived: boolean }>(
  ref: string | null,
  byRef: readonly R[],
  sameKey: readonly R[],
): Decision<R> {
  if (ref !== null) {
    if (byRef.length > 0) return { kind: "skip" };
    if (sameKey.some((row) => !row.archived && row.sourceRef !== null && row.sourceRef !== ref)) return { kind: "conflict" };
    const unlinked = sameKey.filter((row) => !row.archived && row.sourceRef === null);
    if (unlinked.length === 1 && unlinked[0] !== undefined) return { kind: "link", row: unlinked[0] };
    if (unlinked.length >= 2) return { kind: "ambiguous" };
  }
  return sameKey.length > 0 ? { kind: "skip" } : { kind: "add" };
}

interface PlayerWork extends Row {
  name: string;
}

interface MatchWork extends Row {
  readonly opponent: string;
  readonly date: string;
  readonly isHome: boolean;
  readonly round: number | null;
}

const matchLabel = (row: { opponent: string; isHome: boolean; date: string; round: number | null }): MatchLabel => ({
  opponent: row.opponent,
  isHome: row.isHome,
  date: row.date,
  round: row.round,
});

/**
 * The refresh plan (RR-2): what applying the RFAF snapshot to the current rows would add and link, plus warnings.
 * Pure (D-04): no clock, no I/O, same input gives the same output. Elements are decided in page order against a
 * working set that includes the rows added or linked earlier in the run, so in-payload duplicates fall out as silent
 * skips. Missing-upstream warnings only concern ACTIVE rows that carry a `source_ref` (manual-only rows are ours).
 */
export function buildRefreshPlan(incoming: RefreshIncoming, current: SourceState): RefreshPlan {
  const playerRows: PlayerWork[] = current.players.map((p: SourcePlayerRow) => ({
    id: p.id,
    key: normalizeKey(p.name),
    archived: p.archived,
    sourceRef: p.sourceRef,
    stored: null,
    name: p.name,
  }));
  const matchRows: MatchWork[] = current.matches.map((m) => ({
    id: m.id,
    key: normalizeKey(m.opponent),
    archived: m.archived,
    sourceRef: m.sourceRef,
    stored: m,
    opponent: m.opponent,
    date: m.date,
    isHome: m.isHome,
    round: m.round,
  }));
  const storedPlayers = [...playerRows];
  const storedMatches = [...matchRows];

  const warnings: RefreshWarning[] = [];
  const playerAdds: PlayerAddition[] = [];
  const playerLinks: PlayerLink[] = [];
  const matchAdds: MatchAddition[] = [];
  const matchLinks: MatchLink[] = [];

  for (const player of incoming.players) {
    const key = normalizeKey(player.name);
    const decision = decide(
      player.sourceRef,
      playerRows.filter((row) => player.sourceRef !== null && row.sourceRef === player.sourceRef),
      playerRows.filter((row) => row.key === key),
    );
    if (decision.kind === "conflict" || decision.kind === "ambiguous") {
      warnings.push({ kind: decision.kind === "conflict" ? "ref-conflict" : "ambiguous", item: { entity: "player", name: player.name } });
    } else if (decision.kind === "link" && decision.row.id !== null && player.sourceRef !== null) {
      decision.row.sourceRef = player.sourceRef;
      playerLinks.push({ id: decision.row.id, name: decision.row.name, sourceRef: player.sourceRef });
    } else if (decision.kind === "add") {
      playerRows.push({ id: null, key, archived: false, sourceRef: player.sourceRef, stored: null, name: player.name });
      playerAdds.push({ name: player.name, sourceRef: player.sourceRef });
    }
  }

  for (const match of incoming.matches) {
    const key = normalizeKey(match.opponent);
    const byRef = matchRows.filter((row) => match.sourceRef !== null && row.sourceRef === match.sourceRef);
    const decision = decide(
      match.sourceRef,
      byRef,
      matchRows.filter((row) => row.key === key && row.date === match.date && row.isHome === match.isHome),
    );
    if (decision.kind === "skip" && byRef.length > 0) {
      const held = byRef.find((row) => !row.archived && row.date !== match.date);
      if (held?.stored) {
        warnings.push({ kind: "match-date-changed", match: matchLabel(held), upstreamDate: match.date, hasEvents: held.stored.hasEvents });
      }
    } else if (decision.kind === "conflict" || decision.kind === "ambiguous") {
      warnings.push({ kind: decision.kind === "conflict" ? "ref-conflict" : "ambiguous", item: { entity: "match", ...matchLabel(match) } });
    } else if (decision.kind === "link" && decision.row.id !== null && match.sourceRef !== null) {
      decision.row.sourceRef = match.sourceRef;
      matchLinks.push({
        id: decision.row.id,
        ...matchLabel(decision.row),
        sourceRef: match.sourceRef,
        hasEvents: decision.row.stored?.hasEvents ?? false,
      });
    } else if (decision.kind === "add") {
      matchRows.push({ id: null, key, archived: false, sourceRef: match.sourceRef, stored: null, ...matchLabel(match) });
      matchAdds.push({ ...matchLabel(match), sourceRef: match.sourceRef });
    }
  }

  const incomingPlayerRefs = new Set(incoming.players.map((p) => p.sourceRef));
  for (const row of storedPlayers) {
    if (!row.archived && row.sourceRef !== null && !incomingPlayerRefs.has(row.sourceRef)) {
      warnings.push({ kind: "player-missing", player: { name: row.name } });
    }
  }
  const incomingMatchRefs = new Set(incoming.matches.map((m) => m.sourceRef));
  for (const row of storedMatches) {
    const stored = row.stored;
    if (stored !== null && !stored.archived && stored.sourceRef !== null && !incomingMatchRefs.has(stored.sourceRef)) {
      warnings.push({ kind: "match-missing", match: matchLabel(stored), hasEvents: stored.hasEvents });
    }
  }

  return {
    additions: { players: playerAdds, matches: matchAdds },
    links: { players: playerLinks, matches: matchLinks },
    warnings,
    fixturesWithoutDate: incoming.fixturesWithoutDate,
  };
}
