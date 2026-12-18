// @vitest-environment node
import { createHash } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Viewer } from "@/application/access/viewer";
import { buildImportPayload } from "@/application/importer/import-payload";
import { buildRefreshPlan } from "@/application/importer/refresh-plan";
import type { ImportedFixture, ImportedPlayer, SourceRef, TeamImporter } from "@/application/importer/team-importer";
import { confirmTeamRefresh, previewTeamRefresh, type TeamRefreshDeps } from "@/application/importer/team-refresh";
import { FORMAT_PRESETS } from "@/domain/team";
import { createTeamCatalog, type TeamCatalogClient } from "@/infrastructure/supabase/team-catalog";
import { createTeamImportStore } from "@/infrastructure/supabase/team-import-store";
import { createTeamSourceState } from "@/infrastructure/supabase/team-source-state";
import { createTeamSourceStore } from "@/infrastructure/supabase/team-source-store";

import { admin, cleanup, createClubAdmin, createTeamWithoutMembers } from "./support";

// Parity of the pure plan (TypeScript) and the import RPC (SQL) on the shared per-row decision, against the local
// stack. Fictitious data only; the RFAF is never contacted (the importer here is a stub).

type Writer = { from(table: string): { insert(rows: unknown): Promise<{ error: { message: string } | null }> } };

interface SeedPlayer {
  name: string;
  ref?: string;
  archived?: boolean;
}
interface SeedMatch {
  opponent: string;
  date: string;
  round: number | null;
  isHome?: boolean;
  ref?: string;
  archived?: boolean;
  events?: boolean;
}
interface Scenario {
  label: string;
  players?: SeedPlayer[];
  matches?: SeedMatch[];
  incomingPlayers: string[];
  incomingFixtures: { opponent: string; date: string; round: number | null; isHome?: boolean }[];
  /** Expected plan and RPC outcome: players/matches added and linked. */
  expected: { pa: number; pl: number; ma: number; ml: number };
}

const SCENARIOS: Scenario[] = [
  {
    label: "step 1: a renamed player and a re-dated match are skipped by their ref",
    players: [{ name: "Renamed By Coach", ref: "p:orig name" }],
    matches: [{ opponent: "Re Dated", date: "2027-05-01", round: 1, ref: "m:1:h:re dated" }],
    incomingPlayers: ["Orig Name"],
    incomingFixtures: [{ opponent: "Re Dated", date: "2027-04-01", round: 1 }],
    expected: { pa: 0, pl: 0, ma: 0, ml: 0 },
  },
  {
    label: "step 2: an active different ref wins over an unlinked candidate",
    players: [{ name: "Ana", ref: "p:old ana" }, { name: "ana" }],
    matches: [
      { opponent: "Rival", date: "2027-05-29", round: 5, ref: "m:5:h:rival" },
      { opponent: "rival", date: "2027-05-29", round: 5 },
    ],
    incomingPlayers: ["Ana"],
    incomingFixtures: [{ opponent: "Rival", date: "2027-05-29", round: 9 }],
    expected: { pa: 0, pl: 0, ma: 0, ml: 0 },
  },
  {
    label: "step 3: a single unlinked player and a played match are linked",
    players: [{ name: "jose  perez" }],
    matches: [{ opponent: "Rival CF", date: "2027-01-10", round: 1, events: true }],
    incomingPlayers: ["José Pérez"],
    incomingFixtures: [{ opponent: "Rival CF", date: "2027-01-10", round: 1 }],
    expected: { pa: 0, pl: 1, ma: 0, ml: 1 },
  },
  {
    label: "step 3: two unlinked rows are ambiguous: no link and no insert",
    players: [{ name: "Ana" }, { name: "ANA" }],
    matches: [
      { opponent: "Twin", date: "2027-06-01", round: 2 },
      { opponent: "twin", date: "2027-06-01", round: 2 },
    ],
    incomingPlayers: ["Ana"],
    incomingFixtures: [{ opponent: "Twin", date: "2027-06-01", round: 2 }],
    expected: { pa: 0, pl: 0, ma: 0, ml: 0 },
  },
  {
    label: "step 4: archived-only natural keys are skipped silently",
    players: [{ name: "Ana", archived: true }],
    matches: [{ opponent: "Gone", date: "2027-06-08", round: 3, archived: true }],
    incomingPlayers: ["Ana"],
    incomingFixtures: [{ opponent: "Gone", date: "2027-06-08", round: 3 }],
    expected: { pa: 0, pl: 0, ma: 0, ml: 0 },
  },
  {
    label: "an archived row with a different ref is skipped silently",
    players: [{ name: "Ana", ref: "p:old ana", archived: true }],
    matches: [{ opponent: "Gone", date: "2027-06-08", round: 3, ref: "m:7:h:gone", archived: true }],
    incomingPlayers: ["Ana"],
    incomingFixtures: [{ opponent: "Gone", date: "2027-06-08", round: 3 }],
    expected: { pa: 0, pl: 0, ma: 0, ml: 0 },
  },
  {
    label: "a match without a round: a natural-key duplicate is skipped, a new one is inserted with a NULL ref",
    matches: [{ opponent: "Rival CF", date: "2027-01-10", round: null }],
    incomingPlayers: [],
    incomingFixtures: [
      { opponent: "Rival CF", date: "2027-01-10", round: null },
      { opponent: "Nuevo FC", date: "2027-02-01", round: null },
    ],
    expected: { pa: 0, pl: 0, ma: 1, ml: 0 },
  },
  {
    label: "in-payload duplicates: the first wins",
    incomingPlayers: ["Ana", "ANA", "  ana "],
    incomingFixtures: [
      { opponent: "Dup FC", date: "2027-07-01", round: 4 },
      { opponent: "dup fc", date: "2027-07-01", round: 4 },
    ],
    expected: { pa: 1, pl: 0, ma: 1, ml: 0 },
  },
  {
    label: "a team without rows (created in 3.1): everything is added",
    incomingPlayers: ["Uno", "Dos", "Tres"],
    incomingFixtures: [
      { opponent: "Primero", date: "2027-08-01", round: 1, isHome: false },
      { opponent: "Segundo", date: "2027-08-08", round: 2 },
    ],
    expected: { pa: 3, pl: 0, ma: 2, ml: 0 },
  },
];

let adminSession: Awaited<ReturnType<typeof createClubAdmin>>;
const viewer = (userId: string): Viewer => ({ userId, isClubAdmin: true });
const asPlayers = (names: string[]): ImportedPlayer[] => names.map((name) => ({ name, shirtNumber: null }));
const asFixtures = (rows: Scenario["incomingFixtures"]): ImportedFixture[] =>
  rows.map((row) => ({ round: row.round, date: row.date, time: null, opponent: row.opponent, isHome: row.isHome ?? true }));

async function seed(teamId: string, scenario: Pick<Scenario, "players" | "matches">) {
  const writer = adminSession.client as unknown as Writer;
  const players = (scenario.players ?? []).map((p, index) => ({
    team_id: teamId,
    name: p.name,
    sort_order: index,
    source_ref: p.ref ?? null,
    archived_at: p.archived ? new Date().toISOString() : null,
  }));
  if (players.length > 0) {
    const inserted = await writer.from("players").insert(players);
    if (inserted.error) throw new Error(`seed players: ${inserted.error.message}`);
  }
  const matches = (scenario.matches ?? []).map((m) => ({
    team_id: teamId,
    opponent: m.opponent,
    is_home: m.isHome ?? true,
    match_date: m.date,
    round: m.round,
    format: FORMAT_PRESETS.F7,
    source_ref: m.ref ?? null,
    archived_at: m.archived ? new Date().toISOString() : null,
  }));
  if (matches.length > 0) {
    const inserted = await writer.from("matches").insert(matches);
    if (inserted.error) throw new Error(`seed matches: ${inserted.error.message}`);
  }
  for (const match of (scenario.matches ?? []).filter((m) => m.events)) {
    const row = await admin.from("matches").select("id").eq("team_id", teamId).eq("opponent", match.opponent).single();
    const event = await admin
      .from("match_events")
      .insert({ match_id: row.data?.id, team_id: teamId, event_id: "e1", sequence: 1, at: 1000, event: { id: "e1", type: "x" } });
    if (event.error) throw new Error(`seed events: ${event.error.message}`);
  }
}

async function rows(table: string, teamId: string) {
  const result = await admin.from(table).select("*").eq("team_id", teamId);
  if (result.error) throw new Error(result.error.message);
  return result.data as Record<string, unknown>[];
}

const without = (row: Record<string, unknown>) => {
  const { source_ref: _ref, updated_at: _updated, ...rest } = row;
  return rest;
};

beforeAll(async () => {
  adminSession = await createClubAdmin("refresh-admin");
});
afterAll(cleanup);

describe("plan and RPC agree on the shared per-row decision (RR-8 S6, RR-10, RI-3)", () => {
  it.each(SCENARIOS)("$label", async (scenario) => {
    const teamId = await createTeamWithoutMembers("parity");
    await seed(teamId, scenario);
    const payload = buildImportPayload(asPlayers(scenario.incomingPlayers), asFixtures(scenario.incomingFixtures));
    const state = createTeamSourceState(adminSession.client);
    const store = createTeamImportStore(adminSession.client);
    const playersBefore = await rows("players", teamId);
    const matchesBefore = await rows("matches", teamId);

    const plan = buildRefreshPlan({ players: payload.players, matches: payload.matches, fixturesWithoutDate: 0 }, await state.read(teamId));
    const counts = await store.importTeam(teamId, { players: payload.players, matches: payload.matches });

    expect({ pa: plan.additions.players.length, pl: plan.links.players.length, ma: plan.additions.matches.length, ml: plan.links.matches.length }).toEqual(
      scenario.expected,
    );
    expect(counts).toEqual({
      playersAdded: scenario.expected.pa,
      playersLinked: scenario.expected.pl,
      playersSkipped: payload.players.length - scenario.expected.pa - scenario.expected.pl,
      matchesAdded: scenario.expected.ma,
      matchesLinked: scenario.expected.ml,
      matchesSkipped: payload.matches.length - scenario.expected.ma - scenario.expected.ml,
    });

    // Resulting rows: pre-existing rows differ only in source_ref (and only where the plan linked them) ...
    const playersAfter = await rows("players", teamId);
    const matchesAfter = await rows("matches", teamId);
    expect(playersAfter).toHaveLength(playersBefore.length + scenario.expected.pa);
    expect(matchesAfter).toHaveLength(matchesBefore.length + scenario.expected.ma);
    for (const before of playersBefore) {
      expect(without(playersAfter.find((row) => row.id === before.id) ?? {})).toEqual(without(before));
    }
    for (const before of matchesBefore) {
      expect(without(matchesAfter.find((row) => row.id === before.id) ?? {})).toEqual(without(before));
    }
    const linkedPlayers = plan.links.players.map((link) => link.id).sort();
    const nowLinked = playersAfter.filter((after) => after.source_ref !== null && playersBefore.find((b) => b.id === after.id)?.source_ref === null);
    expect(nowLinked.map((row) => row.id).sort()).toEqual(linkedPlayers);
    // ... and every addition carries exactly the ref the plan announced.
    const addedRefs = playersAfter.filter((after) => !playersBefore.some((b) => b.id === after.id)).map((row) => row.source_ref).sort();
    expect(addedRefs).toEqual(plan.additions.players.map((p) => p.sourceRef).sort());
    const addedMatchRefs = matchesAfter.filter((after) => !matchesBefore.some((b) => b.id === after.id)).map((row) => row.source_ref).sort();
    expect(addedMatchRefs).toEqual(plan.additions.matches.map((m) => m.sourceRef).sort());

    // A played match keeps its events untouched when it is linked (RR-6 S1).
    if (scenario.matches?.some((m) => m.events)) expect(await rows("match_events", teamId)).toHaveLength(1);

    // Idempotence on both sides: the plan over the new state and a second RPC call do nothing (RR-10).
    const again = buildRefreshPlan({ players: payload.players, matches: payload.matches, fixturesWithoutDate: 0 }, await state.read(teamId));
    expect([again.additions.players, again.additions.matches, again.links.players, again.links.matches].map((list) => list.length)).toEqual([0, 0, 0, 0]);
    const second = await store.importTeam(teamId, { players: payload.players, matches: payload.matches });
    expect([second.playersAdded, second.playersLinked, second.matchesAdded, second.matchesLinked]).toEqual([0, 0, 0, 0]);
  });
});

describe("a coach edit between preview and confirm makes the confirmation stale (RR-8 S6)", () => {
  const importer: TeamImporter = {
    async importTeam() {
      return {
        squad: { teamRef: "ref" as SourceRef, teamName: "Fixture", players: asPlayers(["Ana", "Berta"]) },
        fixtures: [],
      };
    },
  };

  it("writes nothing when the edit changes the links, then applies the fresh fingerprint", async () => {
    const teamId = await createTeamWithoutMembers("stale");
    await admin.from("team_sources").insert({ team_id: teamId, calendar_url: "https://www.rfaf.es/c", team_url: "https://www.rfaf.es/t" });
    await seed(teamId, { players: [{ name: "Ana" }] });
    const deps: TeamRefreshDeps = {
      importer,
      teams: createTeamCatalog(adminSession.client as unknown as TeamCatalogClient),
      sources: createTeamSourceStore(adminSession.client),
      state: createTeamSourceState(adminSession.client),
      imports: createTeamImportStore(adminSession.client),
      digest: (text) => createHash("sha256").update(text).digest("hex"),
    };
    const actor = viewer(adminSession.userId);

    const preview = await previewTeamRefresh(deps, actor, { teamId });
    if (!preview.ok || preview.value.kind !== "preview") throw new Error("expected a preview");
    expect(preview.value.plan.links.players.map((link) => link.name)).toEqual(["Ana"]);
    expect(preview.value.plan.additions.players.map((p) => p.name)).toEqual(["Berta"]);

    // The coach archives Ana before the admin confirms: the link disappears, so the writes differ.
    await admin.from("players").update({ archived_at: new Date().toISOString() }).eq("team_id", teamId).eq("name", "Ana");
    const refused = await confirmTeamRefresh(deps, actor, { teamId, fingerprint: preview.value.fingerprint });

    if (!refused.ok || refused.value.kind !== "preview") throw new Error("expected a fresh preview");
    expect(refused.value.stale).toBe(true);
    expect(refused.value.fingerprint).not.toBe(preview.value.fingerprint);
    expect((await rows("players", teamId)).map((row) => [row.name, row.source_ref])).toEqual([["Ana", null]]);

    const applied = await confirmTeamRefresh(deps, actor, { teamId, fingerprint: refused.value.fingerprint });

    expect(applied.ok && applied.value.kind).toBe("done");
    expect((await rows("players", teamId)).map((row) => row.source_ref).sort()).toEqual([null, "p:berta"]);

    const next = await previewTeamRefresh(deps, actor, { teamId });
    if (!next.ok || next.value.kind !== "preview") throw new Error("expected a preview");
    expect(next.value.plan.additions.players).toEqual([]);
    expect(next.value.plan.links.players).toEqual([]);
  });
});
