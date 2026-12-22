// @vitest-environment node
import { createHash, randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { familyCalendar } from "@/application/family/family-calendar";
import type { LiveMatchDeps } from "@/application/match/live-ports";
import { getTeamSeasonStats } from "@/application/stats/team-season-stats";
import { FORMAT_PRESETS } from "@/domain/team";
import { createFamilyTokens } from "@/infrastructure/crypto/family-tokens";
import { createFamilyCalendarSource } from "@/infrastructure/supabase/family-calendar-source";
import { createFamilyLinkStore } from "@/infrastructure/supabase/family-link-store";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";
import { createMatchGuestStore } from "@/infrastructure/supabase/match-guest-store";
import { createMatchStore } from "@/infrastructure/supabase/match-store";
import type { QueryClient } from "@/infrastructure/supabase/query-types";
import { createSquadStore } from "@/infrastructure/supabase/squad-store";
import { createTeamStore } from "@/infrastructure/supabase/team-store";

import { admin, cleanup, createAnonClient, createCoach, type Coach } from "./support";

// Season stats against the real database. Two finished matches, a running one and an archived one are seeded with the
// service role; the coach reads them through the real stores under RLS, and an anonymous client reads the family
// document. Fictitious data only; `cleanup` removes the teams (matches, events and guests cascade).

const MINUTE = 60_000;
const HALF = FORMAT_PRESETS.F7.periodMinutes * MINUTE;
/** Seconds of a player on the pitch for a whole match of the format (period end meets the next kickoff only). */
const MATCH_SECONDS = (FORMAT_PRESETS.F7.periods * HALF) / 1000;
const START = Date.now() - 4 * 60 * MINUTE;

let owner: Coach;
let outsider: Coach;
const ids = { ana: "", beto: "", cleo: "", quique: "", rita: "", leoA: randomUUID(), leoB: randomUUID(), zeta: randomUUID() };
const matchIds = { a: randomUUID(), b: randomUUID(), running: randomUUID(), archived: randomUUID() };

const must = <T>(result: { error: { message: string } | null; data?: T }, what: string): T => {
  if (result.error) throw new Error(`Could not seed ${what}: ${result.error.message}`);
  return result.data as T;
};

async function addPlayer(name: string, sortOrder: number, archived: boolean): Promise<string> {
  const row = await admin
    .from("players")
    .insert({ team_id: owner.teamId, name, sort_order: sortOrder, archived_at: archived ? new Date().toISOString() : null })
    .select("id")
    .single();
  return (must(row, `player ${name}`) as { id: string }).id;
}

async function addMatch(id: string, opponent: string, isHome: boolean, date: string, archived = false): Promise<void> {
  must(
    await admin.from("matches").insert({
      id,
      team_id: owner.teamId,
      opponent,
      is_home: isHome,
      match_date: date,
      format: FORMAT_PRESETS.F7,
      archived_at: archived ? new Date().toISOString() : null,
    }),
    `match ${opponent}`,
  );
}

async function addEvents(matchId: string, events: readonly Record<string, unknown>[]): Promise<void> {
  const rows = events.map((event, index) => ({
    match_id: matchId,
    team_id: owner.teamId,
    event_id: event.id as string,
    sequence: index + 1,
    at: event.at as number,
    event,
  }));
  must(await admin.from("match_events").insert(rows), "events");
}

const goal = (id: string, at: number, scorer: string) => ({ id, at, type: "goal-scored", scorer });
const periods = (prefix: string, startAt: number) => [
  { id: `${prefix}-s1`, at: startAt, type: "period-started" },
  { id: `${prefix}-e1`, at: startAt + HALF, type: "period-ended" },
  { id: `${prefix}-s2`, at: startAt + HALF + 5 * MINUTE, type: "period-started" },
  { id: `${prefix}-e2`, at: startAt + 2 * HALF + 5 * MINUTE, type: "period-ended" },
];

beforeAll(async () => {
  owner = await createCoach("stats-owner");
  outsider = await createCoach("stats-outsider");

  ids.ana = await addPlayer("Ana", 0, false);
  ids.beto = await addPlayer("Beto", 1, false);
  ids.cleo = await addPlayer("Cleo", 2, false);
  ids.quique = await addPlayer("Quique", 3, true);
  ids.rita = await addPlayer("Rita", 4, true);
  const kit = must(await admin.from("kits").insert({ team_id: owner.teamId, name: "Home" }).select("id").single(), "kit") as { id: string };
  must(await admin.from("player_kit_numbers").insert({ team_id: owner.teamId, player_id: ids.ana, kit_id: kit.id, number: 7 }), "number");

  await addMatch(matchIds.a, "Rival Uno", true, "2026-12-10");
  await addMatch(matchIds.b, "Rival Dos", false, "2026-12-11");
  await addMatch(matchIds.running, "Rival En Juego", true, new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10));
  await addMatch(matchIds.archived, "Rival Archivado", true, "2026-12-12", true);
  must(
    await admin.from("match_guests").insert([
      { id: ids.leoA, team_id: owner.teamId, match_id: matchIds.a, name: "Leo" },
      { id: ids.zeta, team_id: owner.teamId, match_id: matchIds.a, name: "Zeta" },
      { id: ids.leoB, team_id: owner.teamId, match_id: matchIds.b, name: "Leo" },
    ]),
    "guests",
  );

  // A: Ana and Quique play it all; goals by Ana, the guest Leo and the archived Quique.
  await addEvents(matchIds.a, [
    { id: "a-lineup", at: START - MINUTE, type: "lineup-set", starters: [ids.ana, ids.quique], bench: [ids.beto] },
    ...periods("a", START),
    goal("a-g1", START + 5 * MINUTE, ids.ana),
    goal("a-g2", START + 8 * MINUTE, ids.leoA),
    goal("a-g3", START + 9 * MINUTE, ids.quique),
  ]);
  // B: Ana and Beto play it all; a voided goal, a rival goal and an own goal by the rival change nothing for players.
  await addEvents(matchIds.b, [
    { id: "b-lineup", at: START - MINUTE, type: "lineup-set", starters: [ids.ana, ids.beto], bench: [] },
    ...periods("b", START),
    goal("b-g1", START + 5 * MINUTE, ids.ana),
    goal("b-g2", START + 6 * MINUTE, ids.beto),
    goal("b-g3", START + 7 * MINUTE, ids.beto),
    { id: "b-void", at: START + 7 * MINUTE + 1, type: "void", targetId: "b-g3" },
    goal("b-g4", START + 8 * MINUTE, ids.leoB),
    goal("b-g5", START + 9 * MINUTE, ids.leoB),
    { id: "b-opp", at: START + 10 * MINUTE, type: "opponent-goal-scored" },
    { id: "b-own", at: START + 11 * MINUTE, type: "goal-scored", opponentOwnGoal: true },
  ]);
  // A match still running and an archived finished one: neither feeds the table.
  const kickoff = Date.now() - 5 * MINUTE;
  await addEvents(matchIds.running, [
    { id: "r-lineup", at: kickoff - MINUTE, type: "lineup-set", starters: [ids.cleo], bench: [] },
    { id: "r-start", at: kickoff, type: "period-started" },
    goal("r-g1", kickoff + MINUTE, ids.cleo),
  ]);
  await addEvents(matchIds.archived, [
    { id: "x-lineup", at: START - MINUTE, type: "lineup-set", starters: [ids.rita], bench: [] },
    ...periods("x", START),
    goal("x-g1", START + 5 * MINUTE, ids.rita),
  ]);
});

afterAll(cleanup);

const depsOf = (client: QueryClient): LiveMatchDeps => ({
  team: createTeamStore(client),
  matches: createMatchStore(client),
  events: createMatchEventStore(client),
  guests: createMatchGuestStore(client),
  squad: createSquadStore(client),
  newId: () => randomUUID(),
  clock: { now: () => Date.now() },
});

describe("coach season stats over Supabase", () => {
  it("sums two finished matches into the table: whole squad, archived player, guests by name", async () => {
    const result = await getTeamSeasonStats(depsOf(owner.client), { userId: owner.userId, isClubAdmin: false }, { teamId: owner.teamId });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { rows, countedMatches, skippedMatches } = result.value;
    expect(countedMatches).toBe(2);
    expect(skippedMatches).toBe(0);
    // Squad in manual order, then the archived player who took part, then guests who took part (Zeta did not).
    expect(rows.map((row) => `${row.kind}:${row.name}`)).toEqual(["player:Ana", "player:Beto", "player:Cleo", "archived:Quique", "guest:Leo"]);
    const byName = Object.fromEntries(rows.map((row) => [row.name, row]));
    // A player who starts and is never replaced is on the pitch for every period of the format.
    expect(byName.Ana).toMatchObject({ numbers: [7], matchesPlayed: 2, seconds: 2 * MATCH_SECONDS, goals: 2 });
    expect(byName.Beto).toMatchObject({ matchesPlayed: 1, seconds: MATCH_SECONDS, goals: 1 });
    expect(byName.Cleo).toMatchObject({ matchesPlayed: 0, seconds: 0, goals: 0 });
    expect(byName.Quique).toMatchObject({ matchesPlayed: 1, seconds: MATCH_SECONDS, goals: 1 });
    expect(byName.Leo).toMatchObject({ numbers: [], matchesPlayed: 2, seconds: 0, goals: 3 });
  });

  it("orders the squad block by the chosen column and keeps archived players and guests last", async () => {
    const result = await getTeamSeasonStats(
      depsOf(owner.client),
      { userId: owner.userId, isClubAdmin: false },
      { teamId: owner.teamId, sort: { column: "goals", direction: "desc" } },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rows.map((row) => row.name)).toEqual(["Ana", "Beto", "Cleo", "Quique", "Leo"]);
    const reversed = await getTeamSeasonStats(
      depsOf(owner.client),
      { userId: owner.userId, isClubAdmin: false },
      { teamId: owner.teamId, sort: { column: "goals", direction: "asc" } },
    );
    expect(reversed.ok && reversed.value.rows.map((row) => row.name)).toEqual(["Cleo", "Beto", "Ana", "Quique", "Leo"]);
  });

  it("answers a coach of another team exactly as it answers a team that does not exist (RLS)", async () => {
    const viewer = { userId: outsider.userId, isClubAdmin: false };
    const refused = await getTeamSeasonStats(depsOf(outsider.client), viewer, { teamId: owner.teamId });
    const missing = await getTeamSeasonStats(depsOf(outsider.client), viewer, { teamId: randomUUID() });

    expect(refused).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(refused).toEqual(missing);
  });
});

const hashOf = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
const ALLOWED_TYPES = new Set(["period-started", "clock-paused", "clock-resumed", "period-ended", "goal-scored", "opponent-goal-scored", "void"]);

describe("family season document over Supabase", () => {
  it("gives the anon role score-only events, names and archived scorers, and never a lineup or an archived match", async () => {
    const token = randomBytes(32).toString("base64url");
    await createFamilyLinkStore(owner.client).create(owner.teamId, hashOf(token));

    const raw = await createAnonClient().rpc("family_calendar", { p_token_hash: hashOf(token) });
    const document = raw.data as {
      matches: { opponent: string; events: { event: { type: string } }[] }[];
      players: { name: string; numbers: number[] }[];
      archived_scorers: { name: string }[];
    };
    expect(Object.keys(document).sort()).toEqual(["archived_scorers", "matches", "players", "team_name"]);
    expect(document.matches.map((match) => match.opponent).sort()).toEqual(["Rival Dos", "Rival En Juego", "Rival Uno"]);
    const types = document.matches.flatMap((match) => match.events.map((entry) => entry.event.type));
    expect(types.length).toBeGreaterThan(10);
    expect(types.every((type) => ALLOWED_TYPES.has(type))).toBe(true);
    expect(document.players.map((player) => player.name)).toEqual(["Ana", "Beto", "Cleo"]);
    expect(document.players[0]).toEqual({ id: ids.ana, name: "Ana", numbers: [7] });
    expect(document.archived_scorers.map((scorer) => scorer.name)).toEqual(["Quique"]);
    const text = JSON.stringify(document);
    expect(text).not.toMatch(/lineup|starters|"bench|"type":"substitution/);
    expect(text).not.toContain("Rita");
    expect(text).not.toContain("Archivado");
  });

  it("folds into results and the goals list of the finished matches only, with guests grouped by name", async () => {
    const token = randomBytes(32).toString("base64url");
    await createFamilyLinkStore(owner.client).remove(owner.teamId);
    await createFamilyLinkStore(owner.client).create(owner.teamId, hashOf(token));
    const deps = { source: createFamilyCalendarSource(createAnonClient()), tokens: createFamilyTokens() };

    const view = await familyCalendar(deps, token, Date.now());

    expect(view).not.toBeNull();
    if (view === null) return;
    // B is the later finished match; it was played away, so the rival is the home side: 1 - 5.
    expect(view.played.map((match) => [match.opponent, match.result])).toEqual([
      ["Rival Dos", { kind: "score", home: 1, away: 5 }],
      ["Rival Uno", { kind: "score", home: 3, away: 0 }],
    ]);
    expect(view.upcoming.map((match) => [match.opponent, match.result])).toEqual([["Rival En Juego", null]]);
    expect(view.goals).toEqual([
      { name: "Ana", numbers: [7], goals: 2, guest: false },
      { name: "Beto", numbers: [], goals: 1, guest: false },
      { name: "Cleo", numbers: [], goals: 0, guest: false },
      { name: "Quique", numbers: [], goals: 1, guest: false },
      { name: "Leo", numbers: [], goals: 3, guest: true },
      { name: "Zeta", numbers: [], goals: 0, guest: true },
    ]);
    // Nothing a family sees carries playing time.
    expect(JSON.stringify(view)).not.toMatch(/seconds|minutes|matchesPlayed/);
  });

  it("returns null once the link is revoked, and the page-level fold answers null too", async () => {
    const token = randomBytes(32).toString("base64url");
    const store = createFamilyLinkStore(owner.client);
    await store.remove(owner.teamId);
    await store.create(owner.teamId, hashOf(token));
    const source = createFamilyCalendarSource(createAnonClient());
    expect(await source.read(hashOf(token))).not.toBeNull();

    await store.remove(owner.teamId);

    expect(await source.read(hashOf(token))).toBeNull();
    expect(await familyCalendar({ source, tokens: createFamilyTokens() }, token, Date.now())).toBeNull();
  });
});
