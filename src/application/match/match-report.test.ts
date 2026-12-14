import { describe, expect, it } from "vitest";

import type { Match, MatchEvent } from "@/domain/match";
import { COACH, liveSetup } from "@/infrastructure/memory/match-fixture";

import { getMatchReport } from "./match-report";
import { liveRoster } from "./live-view";
import { buildMinutesReport } from "./minutes-report";
import { saveMatch } from "./save-match";

type Setup = Awaited<ReturnType<typeof liveSetup>>;

async function newMatch(s: Setup): Promise<Match> {
  const result = await saveMatch(s.deps, COACH, {
    teamId: s.teamId,
    opponent: "Atlético Güéjar",
    isHome: true,
    date: "2026-12-20",
    time: "11:00",
    round: 5,
    competition: "4ª Andaluza",
  });
  if (!result.ok) throw new Error(`fixture failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

async function setup() {
  const s = await liveSetup();
  for (const id of ["a", "b", "old"]) {
    await s.squad.savePlayer(s.teamId, { id, teamId: s.teamId, name: id.toUpperCase(), shirtNumbers: {}, ...(id === "a" ? { position: "GK" as const } : {}) });
  }
  const match = await newMatch(s);
  await s.guests.add(s.teamId, { id: "g1", name: "Pablo", matchId: match.id });
  return { s, match };
}

const append = async (s: Setup, match: Match, ...events: MatchEvent[]) => {
  for (const event of events) await s.events.append(match.id, event);
};

const FULL: MatchEvent[] = [
  { id: "l", at: 0, type: "lineup-set", starters: ["a", "old"], bench: ["b", "g1"] },
  { id: "s1", at: 0, type: "period-started" },
  { id: "e1", at: 600_000, type: "period-ended" },
  { id: "s2", at: 700_000, type: "period-started" },
  { id: "sub", at: 800_000, type: "substitution", outPlayerId: "old", inPlayerId: "g1" },
  { id: "e2", at: 1_300_000, type: "period-ended" },
];
const input = (s: Setup, match: Match) => ({ teamId: s.teamId, matchId: match.id });

describe("getMatchReport", () => {
  it("rejects a viewer that is not signed in and a team the viewer cannot see", async () => {
    const { s, match } = await setup();
    expect(await getMatchReport(s.deps, null, input(s, match))).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(await getMatchReport(s.deps, COACH, { teamId: "10000000-0000-4000-8000-0000000000ff", matchId: match.id })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
  });

  it("answers not-found for an unknown match", async () => {
    const { s } = await setup();
    expect(await getMatchReport(s.deps, COACH, { teamId: s.teamId, matchId: "10000000-0000-4000-8000-0000000000ff" })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
  });

  it("builds the report of a finished match with guests and archived players resolved", async () => {
    const { s, match } = await setup();
    await append(s, match, ...FULL);
    await s.squad.archivePlayer(s.teamId, "old");

    const result = await getMatchReport(s.deps, COACH, input(s, match));

    if (!result.ok || result.value.kind !== "ready") throw new Error("expected a ready report");
    const rows = result.value.report.rows;
    expect(rows.map((row) => row[1])).toEqual(["A (POR)", "OLD", "B", "Pablo (INV)"]);
    expect(rows[3]).toEqual(["—", "Pablo (INV)", "00:00", "08:20", "08:20"]);
  });

  it("reports an archived finished match", async () => {
    const { s, match } = await setup();
    await append(s, match, ...FULL);
    await s.matches.archive(s.teamId, match.id);

    const result = await getMatchReport(s.deps, COACH, input(s, match));

    expect(result).toMatchObject({ ok: true, value: { kind: "ready" } });
  });

  it("is not-ended for an unfinished match, archived or not", async () => {
    const { s, match } = await setup();
    await append(s, match, ...FULL.slice(0, 4));
    expect(await getMatchReport(s.deps, COACH, input(s, match))).toEqual({ ok: true, value: { kind: "not-ended" } });

    await s.matches.archive(s.teamId, match.id);
    expect(await getMatchReport(s.deps, COACH, input(s, match))).toEqual({ ok: true, value: { kind: "not-ended" } });
  });

  it("has the same content as the console builder for the same log", async () => {
    const { s, match } = await setup();
    await append(s, match, ...FULL, { id: "g", at: 900_000, type: "goal-scored", scorer: "a" });
    const log = await s.events.list(match.id);
    const roster = liveRoster({
      kitId: match.kitId,
      players: await s.squad.listPlayers(s.teamId, { archived: false }),
      archivedPlayers: await s.squad.listPlayers(s.teamId, { archived: true }),
      guests: await s.guests.list(s.teamId, match.id),
    });
    const team = await s.deps.team.load(s.teamId);

    const direct = buildMinutesReport({
      log,
      format: match.format,
      roster,
      meta: {
        ownName: team?.name ?? "",
        rivalName: match.opponent,
        date: match.date,
        kickoffAt: match.kickoffAt,
        competition: match.competition,
        round: match.round,
      },
    });

    expect(await getMatchReport(s.deps, COACH, input(s, match))).toEqual({ ok: true, value: direct });
  });
});
