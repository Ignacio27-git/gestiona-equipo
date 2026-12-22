import type { Viewer } from "@/application/access/viewer";
import type { LiveMatchDeps } from "@/application/match/live-ports";
import { MalformedEventLogError } from "@/application/match/event-store";
import { isMatchOver } from "@/application/match/live-view";
import { asTeamMember } from "@/application/team/guard";
import type { TeamDetails, TeamResult } from "@/application/team/ports";
import { aggregateSeason, projectMatch, type CountedMatch, type RecordedEvent, type SeasonTally } from "@/domain/match";
import type { Player } from "@/domain/player";
import { ok } from "@/domain/shared/result";

import { sortSeasonRows, type SeasonStatsRow, type StatsSortMode } from "./presentation";

export interface TeamSeasonStatsInput {
  readonly teamId: unknown;
  /** The order to apply; manual when absent. */
  readonly sort?: StatsSortMode;
}

export interface TeamSeasonStatsView {
  readonly team: { readonly id: string; readonly name: string };
  readonly rows: readonly SeasonStatsRow[];
  readonly sort: StatsSortMode;
  /** Finished matches that fed the table. */
  readonly countedMatches: number;
  /** Finished-or-not matches whose log could not be projected; they feed nothing (TS-11). */
  readonly skippedMatches: number;
}

const NO_TALLY: SeasonTally = { matchesPlayed: 0, seconds: 0, goals: 0 };

/** Shirt numbers of the team's active kits, in kit order. */
function numbersOf(player: Player, team: TeamDetails): number[] {
  return team.kits.flatMap((kit) => {
    const number = player.shirtNumbers[kit.id];
    return number === undefined ? [] : [number];
  });
}

function playerRow(player: Player, kind: "player" | "archived", tally: SeasonTally, team: TeamDetails): SeasonStatsRow {
  return { key: player.id, name: player.name, numbers: numbersOf(player, team), kind, ...tally };
}

/** The log of a match, or null when a stored row cannot be read back; any other failure is an outage and propagates. */
async function readLog(deps: LiveMatchDeps, matchId: string): Promise<readonly RecordedEvent[] | null> {
  try {
    return await deps.events.list(matchId);
  } catch (error) {
    if (error instanceof MalformedEventLogError) return null;
    throw error;
  }
}

/**
 * The season table of one team (TS-1..TS-14): every finished, non-archived match is projected from its events and
 * summed by the pure domain aggregator; nothing is stored (D-11). The whole active squad is listed, archived players
 * and guests only when they took part. A match whose log cannot be projected is skipped and counted; one that is not
 * over (same `isMatchOver` gate as the minutes report) contributes nothing. Runs under the caller's session.
 */
export function getTeamSeasonStats(
  deps: LiveMatchDeps,
  viewer: Viewer | null,
  input: TeamSeasonStatsInput,
): Promise<TeamResult<TeamSeasonStatsView>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const sort: StatsSortMode = input.sort ?? { column: "manual" };
    const [matches, squad, archivedPlayers] = await Promise.all([
      deps.matches.list(team.id, { archived: false }),
      deps.squad.listPlayers(team.id, { archived: false }),
      deps.squad.listPlayers(team.id, { archived: true }),
    ]);
    const now = deps.clock.now();

    type Outcome = { readonly kind: "counted"; readonly match: CountedMatch } | { readonly kind: "skipped" | "open" };
    const perMatch = await Promise.all(
      matches.map(async (match): Promise<Outcome> => {
        const [log, guests] = await Promise.all([readLog(deps, match.id), deps.guests.list(team.id, match.id)]);
        if (log === null) return { kind: "skipped" };
        const projected = projectMatch(log, match.format, now);
        if (!projected.ok) return { kind: "skipped" };
        const { clock, players, goals } = projected.value;
        if (!isMatchOver(clock.state, clock.period, match.format)) return { kind: "open" };
        return { kind: "counted", match: { players, goals, guests: guests.map((guest) => ({ id: guest.id, name: guest.name })) } };
      }),
    );
    const counted = perMatch.flatMap((entry) => (entry.kind === "counted" ? [entry.match] : []));
    const totals = aggregateSeason(counted);

    const rows: SeasonStatsRow[] = [
      ...squad.map((player) => playerRow(player, "player", totals.byPlayer.get(player.id) ?? NO_TALLY, team)),
      ...archivedPlayers.flatMap((player) => {
        const tally = totals.byPlayer.get(player.id);
        return tally !== undefined && tally.matchesPlayed > 0 ? [playerRow(player, "archived", tally, team)] : [];
      }),
      ...[...totals.byGuestName.entries()]
        .filter(([, tally]) => tally.matchesPlayed > 0)
        .map(([name, tally]): SeasonStatsRow => ({ key: `guest:${name}`, name, numbers: [], kind: "guest", ...tally })),
    ];

    return ok({
      team: { id: team.id, name: team.name },
      rows: sortSeasonRows(rows, sort),
      sort,
      countedMatches: counted.length,
      skippedMatches: perMatch.filter((entry) => entry.kind === "skipped").length,
    });
  });
}
